// Mô phỏng các hàm RPC (Postgres function) — cùng logic với supabase/migrations.
import { randomCode, type Row } from './data'
import { currentUser, getDb, isTeacherOfClass, memberClassIds, saveDb } from './db'

class RpcError extends Error {
  hint?: string
  constructor(code: string, hint?: string) {
    super(code)
    this.hint = hint
  }
}

const nowMs = () => Date.now()
const iso = (ms: number) => new Date(ms).toISOString()
const GRACE = 60_000

function me(): Row {
  const u = currentUser()
  if (!u) throw new RpcError('not_found')
  return u
}

function canTeachAssignment(uid: string, assignmentId: unknown) {
  const a = getDb().assignments.find((x) => x.id === assignmentId)
  return !!a && isTeacherOfClass(uid, a.class_id)
}

function answerIsCorrect(questionId: unknown, selected: unknown[] | undefined): boolean {
  const correct = getDb()
    .choices.filter((c) => c.question_id === questionId && c.is_correct)
    .map((c) => String(c.id))
    .sort()
  const sel = [...new Set((selected ?? []).map(String))].sort()
  return correct.length > 0 && correct.length === sel.length && correct.every((c, i) => c === sel[i])
}

function grade(sub: Row): number {
  const d = getDb()
  return d.questions
    .filter((q) => q.assignment_id === sub.assignment_id)
    .reduce((sum, q) => {
      const ans = d.answers.find((a) => a.submission_id === sub.id && a.question_id === q.id)
      return sum + (answerIsCorrect(q.id, ans?.selected_choice_ids as unknown[]) ? Number(q.points) : 0)
    }, 0)
}

function deadline(sub: Row): number | null {
  const a = getDb().assignments.find((x) => x.id === sub.assignment_id)!
  const c: number[] = []
  if (a.time_limit_minutes) c.push(new Date(sub.started_at as string).getTime() + Number(a.time_limit_minutes) * 60_000)
  if (!a.allow_late) c.push(new Date(a.due_at as string).getTime())
  return c.length ? Math.min(...c) : null
}

function finalize(sub: Row, at: number) {
  const a = getDb().assignments.find((x) => x.id === sub.assignment_id)!
  sub.submitted_at = iso(at)
  sub.score = grade(sub)
  sub.status = at > new Date(a.due_at as string).getTime() + GRACE ? 'late' : 'graded'
}

function finalizeExpired(assignmentId: unknown): number {
  const u = me()
  const teacher = canTeachAssignment(u.id as string, assignmentId)
  let n = 0
  for (const s of getDb().submissions) {
    if (s.assignment_id !== assignmentId || s.status !== 'in_progress') continue
    if (!teacher && s.student_id !== u.id) continue
    const dl = deadline(s)
    if (dl !== null && nowMs() > dl + GRACE) {
      finalize(s, dl)
      n++
    }
  }
  return n
}

const handlers: Record<string, (args: Row) => unknown> = {
  join_class({ p_code }) {
    const u = me()
    if (u.role !== 'student') return { status: 'not_student' }
    const code = String(p_code ?? '').replace(/\s/g, '').toUpperCase()
    const d = getDb()
    const c = d.classes.find((x) => x.join_code === code && !x.deleted_at)
    if (!c) return { status: 'not_found' }
    if (d.class_members.some((m) => m.class_id === c.id && m.student_id === u.id))
      return { status: 'already_member', class_id: c.id, class_name: c.name }
    d.class_members.push({ class_id: c.id, student_id: u.id, joined_at: iso(nowMs()) })
    return { status: 'ok', class_id: c.id, class_name: c.name }
  },

  regenerate_join_code({ p_class_id }) {
    const u = me()
    if (!isTeacherOfClass(u.id as string, p_class_id)) throw new RpcError('forbidden')
    const d = getDb()
    let code = randomCode(6)
    while (d.classes.some((c) => c.join_code === code)) code = randomCode(6)
    d.classes.find((c) => c.id === p_class_id)!.join_code = code
    return code
  },

  my_parent_link_code() {
    const u = me()
    return u.role === 'student' ? u.parent_link_code : null
  },

  class_parent_link_codes({ p_class_id }) {
    const u = me()
    if (!isTeacherOfClass(u.id as string, p_class_id)) return []
    const d = getDb()
    return d.class_members
      .filter((m) => m.class_id === p_class_id)
      .map((m) => d.profiles.find((p) => p.id === m.student_id)!)
      .map((p) => ({ student_id: p.id, full_name: p.full_name, student_code: p.student_code, parent_link_code: p.parent_link_code }))
  },

  finalize_expired_submissions({ p_assignment_id }) {
    return finalizeExpired(p_assignment_id)
  },

  start_quiz({ p_assignment_id }) {
    const u = me()
    const d = getDb()
    if (u.role !== 'student') throw new RpcError('not_found')
    const a = d.assignments.find((x) => x.id === p_assignment_id)
    if (!a || a.deleted_at || !memberClassIds(u.id as string).has(a.class_id)) throw new RpcError('not_found')
    if (a.type !== 'quiz') throw new RpcError('not_quiz')
    if (new Date(a.open_at as string).getTime() > nowMs()) throw new RpcError('not_open')
    finalizeExpired(a.id)
    const mine = d.submissions.filter((s) => s.assignment_id === a.id && s.student_id === u.id)
    const open = mine.find((s) => s.status === 'in_progress')
    if (open) return { submission_id: open.id, resumed: true }
    if (!a.allow_late && nowMs() > new Date(a.due_at as string).getTime()) throw new RpcError('closed')
    if (mine.length >= Number(a.max_attempts)) throw new RpcError('no_attempts_left')
    const sub = {
      id: crypto.randomUUID(),
      assignment_id: a.id,
      student_id: u.id,
      attempt_no: mine.length + 1,
      started_at: iso(nowMs()),
      submitted_at: null,
      status: 'in_progress',
      score: null,
      teacher_comment: null,
      essay_text: null,
    }
    d.submissions.push(sub)
    return { submission_id: sub.id, resumed: false }
  },

  submit_quiz({ p_submission_id }) {
    const u = me()
    const d = getDb()
    const s = d.submissions.find((x) => x.id === p_submission_id && x.student_id === u.id)
    if (!s) throw new RpcError('not_found')
    const a = d.assignments.find((x) => x.id === s.assignment_id)!
    if (a.type !== 'quiz') throw new RpcError('not_quiz')
    if (s.status !== 'in_progress') throw new RpcError('already_submitted')
    const dl = deadline(s)
    finalize(s, dl !== null && nowMs() > dl ? dl : nowMs())
    return { score: s.score, status: s.status, max_score: a.max_score }
  },

  get_quiz_review({ p_submission_id }) {
    const u = me()
    const d = getDb()
    const s = d.submissions.find((x) => x.id === p_submission_id)
    if (!s) throw new RpcError('not_found')
    const teacher = canTeachAssignment(u.id as string, s.assignment_id)
    if (s.student_id !== u.id && !teacher) throw new RpcError('not_found')
    if (s.status === 'in_progress') throw new RpcError('not_submitted')
    const a = d.assignments.find((x) => x.id === s.assignment_id)!
    const reveal =
      teacher || a.show_answers === 'after_submit' || (a.show_answers === 'after_due' && nowMs() > new Date(a.due_at as string).getTime())
    const questions = d.questions
      .filter((q) => q.assignment_id === a.id)
      .sort((x, y) => Number(x.order_index) - Number(y.order_index))
      .map((q) => {
        const ans = d.answers.find((x) => x.submission_id === s.id && x.question_id === q.id)
        const selected = (ans?.selected_choice_ids as unknown[]) ?? []
        return {
          id: q.id,
          order_index: q.order_index,
          content: q.content,
          points: q.points,
          multiple_correct: q.multiple_correct,
          selected,
          correct: reveal ? answerIsCorrect(q.id, selected) : null,
          choices: d.choices
            .filter((c) => c.question_id === q.id)
            .sort((x, y) => Number(x.order_index) - Number(y.order_index))
            .map((c) => ({ id: c.id, content: c.content, is_correct: reveal ? c.is_correct : null })),
        }
      })
    return {
      submission_id: s.id,
      attempt_no: s.attempt_no,
      score: s.score,
      max_score: a.max_score,
      status: s.status,
      submitted_at: s.submitted_at,
      reveal,
      show_answers: a.show_answers,
      due_at: a.due_at,
      questions,
    }
  },

  save_quiz({ p_assignment_id, p_questions }) {
    const u = me()
    const d = getDb()
    const a = d.assignments.find((x) => x.id === p_assignment_id)
    if (!a || !canTeachAssignment(u.id as string, a.id)) throw new RpcError('forbidden')
    if (a.type !== 'quiz') throw new RpcError('not_quiz')
    if (d.submissions.some((s) => s.assignment_id === a.id)) throw new RpcError('quiz_locked')
    const qs = p_questions as Array<{ content: string; points: number; multiple_correct: boolean; choices: Array<{ content: string; is_correct: boolean }> }>
    if (!qs.length) throw new RpcError('invalid_quiz', 'Đề cần ít nhất 1 câu hỏi')
    qs.forEach((q, i) => {
      const n = q.choices.filter((c) => c.is_correct).length
      if (n === 0) throw new RpcError('invalid_quiz', `Câu ${i + 1} chưa chọn đáp án đúng`)
      if (!q.multiple_correct && n > 1) throw new RpcError('invalid_quiz', `Câu ${i + 1} chỉ được có 1 đáp án đúng`)
    })
    const oldQ = new Set(d.questions.filter((q) => q.assignment_id === a.id).map((q) => q.id))
    d.questions = d.questions.filter((q) => !oldQ.has(q.id))
    d.choices = d.choices.filter((c) => !oldQ.has(c.question_id))
    let total = 0
    qs.forEach((q, i) => {
      const qid = crypto.randomUUID()
      d.questions.push({ id: qid, assignment_id: a.id, order_index: i + 1, content: q.content, points: q.points, multiple_correct: q.multiple_correct })
      q.choices.forEach((c, j) =>
        d.choices.push({ id: crypto.randomUUID(), question_id: qid, order_index: j + 1, content: c.content, is_correct: c.is_correct }),
      )
      total += Number(q.points)
    })
    if (total <= 0) throw new RpcError('invalid_quiz', 'Tổng điểm của đề phải lớn hơn 0')
    a.max_score = total
    return total
  },
}

export async function demoRpc(name: string, args: Row = {}) {
  await new Promise((r) => setTimeout(r, 200 + Math.random() * 200))
  const fn = handlers[name]
  if (!fn) return { data: null, error: { message: `demo: chưa hỗ trợ RPC ${name}` }, status: 404 }
  try {
    const data = fn(args)
    saveDb()
    return { data, error: null, status: 200 }
  } catch (e) {
    if (e instanceof RpcError) return { data: null, error: { message: e.message, hint: e.hint, code: 'P0001' }, status: 400 }
    console.error('[demo rpc]', e)
    return { data: null, error: { message: String(e) }, status: 500 }
  }
}
