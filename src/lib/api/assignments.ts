import { FriendlyError } from '../errors'
import { supabase } from '../supabase'
import type {
  Assignment,
  AssignmentFile,
  AssignmentType,
  ClassRow,
  ExamFormat,
  Question,
  QuestionKind,
  ShowAnswersMode,
  Submission,
  SubmissionStatus,
} from '../types'

/** Trạng thái câu trả lời cho mỗi câu (dùng cho TakeQuiz). */
export interface QuizAnswerState {
  selected_choice_ids: string[]
  tf_answers: Record<string, boolean>
  text_answer: string
}

// DB thật: assignments KHÔNG có max_score/deleted_at. max_score (trắc nghiệm) = tổng điểm câu hỏi,
// tính ở client từ questions(points). Tự luận: điểm tối đa đặt khi chấm (submissions.max_score).
const ASSIGNMENT_COLUMNS =
  'id, class_id, title, description, type, exam_format, open_at, due_at, allow_late, allow_pause, time_limit_minutes, max_attempts, shuffle, show_answers, created_at'

/** Cột bài nộp dùng cho danh sách (không kèm essay_text). */
const SUBMISSION_SUMMARY =
  'id, assignment_id, student_id, attempt_no, started_at, submitted_at, status, is_late, score, max_score, teacher_comment'

export type SubmissionSummary = Omit<Submission, 'essay_text' | 'graded_at' | 'paused_at' | 'paused_seconds'>

/** Assignment kèm điểm tối đa tính được (tổng điểm câu hỏi với trắc nghiệm; null với tự luận). */
export type AssignmentView = Assignment & { max_score: number | null }

export interface AssignmentInput {
  title: string
  description: string | null
  type: AssignmentType
  exam_format?: ExamFormat
  open_at: string
  due_at: string
  allow_late: boolean
  allow_pause?: boolean
  time_limit_minutes: number | null
  max_attempts: number
  shuffle: boolean
  show_answers: ShowAnswersMode
}

/** Dữ liệu soạn một câu hỏi bất kỳ loại nào (gửi lên để ghi bảng). */
export interface QuestionDraft {
  kind: QuestionKind
  content: string
  points: number
  explanation: string | null
  multiple_correct: boolean
  /** multiple_choice/true_false: phương án (is_correct). drag_drop: kho phương án (blank_no). */
  choices: Array<{ content: string; is_correct: boolean; blank_no: number | null }>
  /** short_answer: các đáp án chấp nhận. */
  answers: string[]
}

export interface TeacherQuestion extends Question {
  explanation: string | null
  choices: Array<{ id: string; content: string; is_correct: boolean; blank_no: number | null; order_index: number }>
  /** short_answer: các đáp án chấp nhận. */
  answer_keys: string[]
}

// ------------------------------------------------------------------ lỗi RPC

const RPC_ERRORS: Record<string, string> = {
  not_found: 'Không tìm thấy bài tập hoặc em không có quyền làm bài này.',
  not_quiz: 'Bài này không phải bài trắc nghiệm.',
  not_open: 'Bài tập chưa đến giờ mở.',
  closed: 'Bài tập đã hết hạn nộp.',
  no_attempts_left: 'Em đã dùng hết số lần làm bài.',
  already_submitted: 'Bài này đã được nộp rồi.',
  not_submitted: 'Bài chưa được nộp.',
  forbidden: 'Bạn không có quyền sửa bài tập này.',
  quiz_locked: 'Đề đã có học sinh làm nên không thể sửa câu hỏi nữa.',
}

function mapRpcError(error: unknown): unknown {
  if (error && typeof error === 'object' && 'message' in error) {
    const { message } = error as { message?: string }
    if (message && RPC_ERRORS[message]) return new FriendlyError(RPC_ERRORS[message], message)
  }
  return error
}

function check<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw mapRpcError(result.error)
  return result.data
}

/** Tổng điểm các câu hỏi (điểm tối đa trắc nghiệm). null nếu không phải trắc nghiệm / chưa có câu. */
function sumPoints(questions?: Array<{ points: number | string }> | null): number | null {
  if (!questions || questions.length === 0) return null
  return questions.reduce((s, q) => s + Number(q.points), 0)
}

function toAssignmentView(row: Record<string, unknown> & { questions?: Array<{ points: number }> }): AssignmentView {
  const { questions, ...a } = row
  return { ...(a as unknown as Assignment), max_score: a.type === 'quiz' ? sumPoints(questions) : null }
}

// ------------------------------------------------------------------ giáo viên

export interface TeacherAssignmentRow extends AssignmentView {
  submissions: Array<Pick<Submission, 'student_id' | 'status' | 'is_late' | 'score' | 'attempt_no' | 'submitted_at'>>
}

export async function listClassAssignments(classId: string): Promise<TeacherAssignmentRow[]> {
  const rows = check(
    await supabase
      .from('assignments')
      .select(
        `${ASSIGNMENT_COLUMNS}, questions(points), submissions(student_id, status, is_late, score, attempt_no, submitted_at)`,
      )
      .eq('class_id', classId)
      .order('due_at', { ascending: false }),
  ) as unknown as Array<Record<string, unknown> & { submissions: TeacherAssignmentRow['submissions'] }>
  return rows.map((r) => ({ ...toAssignmentView(r), submissions: r.submissions }))
}

export async function getAssignment(assignmentId: string): Promise<AssignmentView | null> {
  const row = check(
    await supabase
      .from('assignments')
      .select(`${ASSIGNMENT_COLUMNS}, questions(points)`)
      .eq('id', assignmentId)
      .maybeSingle(),
  ) as (Record<string, unknown> & { questions?: Array<{ points: number }> }) | null
  return row ? toAssignmentView(row) : null
}

export async function createAssignment(classId: string, input: AssignmentInput): Promise<Assignment> {
  return check(
    await supabase.from('assignments').insert({ class_id: classId, ...input }).select(ASSIGNMENT_COLUMNS).single(),
  ) as Assignment
}

export async function updateAssignment(assignmentId: string, input: AssignmentInput): Promise<Assignment> {
  return check(
    await supabase.from('assignments').update(input).eq('id', assignmentId).select(ASSIGNMENT_COLUMNS).single(),
  ) as Assignment
}

/**
 * Xoá bài tập. DB thật không có deleted_at (đã có hộp xác nhận ở UI).
 * Ràng buộc khoá ngoại ở DB chặn xoá khi đã có bài nộp, giữ đúng nguyên tắc không xoá cứng bài nộp.
 */
export async function softDeleteAssignment(assignmentId: string): Promise<void> {
  const { error } = await supabase.from('assignments').delete().eq('id', assignmentId)
  if (error) {
    if ((error as { code?: string }).code === '23503') {
      throw new FriendlyError('Bài tập đã có bài nộp nên không thể xoá.')
    }
    throw error
  }
}

export async function countSubmissions(assignmentId: string): Promise<number> {
  const { count, error } = await supabase
    .from('submissions')
    .select('id', { count: 'exact', head: true })
    .eq('assignment_id', assignmentId)
  if (error) throw error
  return count ?? 0
}

export async function getQuizQuestions(assignmentId: string): Promise<TeacherQuestion[]> {
  const rows = check(
    await supabase
      .from('questions')
      .select(
        'id, assignment_id, section_id, group_id, order_index, kind, content, points, multiple_correct, ' +
          'choices(id, content, is_correct, blank_no, order_index), ' +
          'question_solutions(explanation), question_answer_keys(answer)',
      )
      .eq('assignment_id', assignmentId)
      .order('order_index'),
  ) as unknown as Array<
    Omit<TeacherQuestion, 'explanation' | 'answer_keys'> & {
      question_solutions: { explanation: string } | { explanation: string }[] | null
      question_answer_keys: Array<{ answer: string }>
    }
  >
  return rows.map((q) => {
    const sol = Array.isArray(q.question_solutions) ? q.question_solutions[0] : q.question_solutions
    return {
      ...q,
      explanation: sol?.explanation ?? null,
      answer_keys: (q.question_answer_keys ?? []).map((k) => k.answer),
      choices: [...q.choices].sort((a, b) => a.order_index - b.order_index),
    }
  })
}

/**
 * Lưu đề trắc nghiệm đủ 4 loại câu. DB thật không có RPC save_quiz — ghi thẳng
 * questions/choices/question_answer_keys/question_solutions (RLS kiểm tra quyền giáo viên).
 * Chặn khi đề đã có bài nộp. Xoá câu cũ rồi chèn lại (các bảng con xoá theo cascade).
 */
export async function saveQuiz(assignmentId: string, questions: QuestionDraft[]): Promise<number> {
  if (questions.length === 0) throw new FriendlyError('Đề cần ít nhất một câu hỏi.', 'invalid_quiz')
  if ((await countSubmissions(assignmentId)) > 0) {
    throw new FriendlyError(RPC_ERRORS.quiz_locked, 'quiz_locked')
  }
  check(await supabase.from('questions').delete().eq('assignment_id', assignmentId))
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i]
    const inserted = check(
      await supabase
        .from('questions')
        .insert({
          assignment_id: assignmentId,
          order_index: i,
          kind: q.kind,
          content: q.content,
          points: q.points,
          multiple_correct: q.multiple_correct,
        })
        .select('id')
        .single(),
    ) as { id: string }
    const qId = inserted.id

    if (q.choices.length > 0) {
      check(
        await supabase.from('choices').insert(
          q.choices.map((c, j) => ({
            question_id: qId,
            order_index: j,
            content: c.content,
            is_correct: c.is_correct,
            blank_no: c.blank_no,
          })),
        ),
      )
    }
    if (q.answers.length > 0) {
      check(await supabase.from('question_answer_keys').insert(q.answers.map((answer) => ({ question_id: qId, answer }))))
    }
    if (q.explanation) {
      check(await supabase.from('question_solutions').insert({ question_id: qId, explanation: q.explanation }))
    }
  }
  return questions.length
}

export async function listAssignmentSubmissions(assignmentId: string): Promise<SubmissionSummary[]> {
  return check(
    await supabase
      .from('submissions')
      .select(SUBMISSION_SUMMARY)
      .eq('assignment_id', assignmentId)
      .order('attempt_no'),
  ) as SubmissionSummary[]
}

// ------------------------------------------------------------------ học sinh

export interface StudentAssignmentRow extends AssignmentView {
  class: Pick<ClassRow, 'id' | 'name' | 'subject'>
  submissions: SubmissionSummary[]
}

export async function listMyAssignments(studentId: string): Promise<StudentAssignmentRow[]> {
  const rows = check(
    await supabase
      .from('assignments')
      .select(`${ASSIGNMENT_COLUMNS}, questions(points), class:classes!inner(id, name, subject), submissions(${SUBMISSION_SUMMARY})`)
      .eq('submissions.student_id', studentId)
      .order('due_at'),
  ) as unknown as Array<Record<string, unknown> & { class: StudentAssignmentRow['class']; submissions: SubmissionSummary[] }>
  return rows.map((r) => ({ ...toAssignmentView(r), class: r.class, submissions: r.submissions }))
}

export async function listMyClassAssignments(classId: string, studentId: string): Promise<StudentAssignmentRow[]> {
  const rows = check(
    await supabase
      .from('assignments')
      .select(`${ASSIGNMENT_COLUMNS}, questions(points), class:classes!inner(id, name, subject), submissions(${SUBMISSION_SUMMARY})`)
      .eq('class_id', classId)
      .eq('submissions.student_id', studentId)
      .order('due_at'),
  ) as unknown as Array<Record<string, unknown> & { class: StudentAssignmentRow['class']; submissions: SubmissionSummary[] }>
  return rows.map((r) => ({ ...toAssignmentView(r), class: r.class, submissions: r.submissions }))
}

export async function getMyAssignment(assignmentId: string, studentId: string): Promise<StudentAssignmentRow | null> {
  const row = check(
    await supabase
      .from('assignments')
      .select(`${ASSIGNMENT_COLUMNS}, questions(points), class:classes!inner(id, name, subject), submissions(${SUBMISSION_SUMMARY})`)
      .eq('id', assignmentId)
      .eq('submissions.student_id', studentId)
      .maybeSingle(),
  ) as (Record<string, unknown> & { class: StudentAssignmentRow['class']; submissions: SubmissionSummary[] }) | null
  return row ? { ...toAssignmentView(row), class: row.class, submissions: row.submissions } : null
}

/** Bắt đầu / tiếp tục một lượt làm. RPC start_attempt trả về dòng submission. */
export async function startQuiz(assignmentId: string): Promise<{ submission_id: string }> {
  const sub = check(await supabase.rpc('start_attempt', { p_assignment_id: assignmentId })) as Submission
  return { submission_id: sub.id }
}

export async function submitQuiz(submissionId: string): Promise<Submission> {
  return check(await supabase.rpc('submit_quiz', { p_submission_id: submissionId })) as Submission
}

export interface QuizForTaking {
  submission: Pick<Submission, 'id' | 'status' | 'started_at'>
  assignment: Pick<Assignment, 'id' | 'title' | 'shuffle' | 'time_limit_minutes' | 'allow_late' | 'due_at'> & {
    max_score: number | null
  }
  questions: Array<
    Pick<Question, 'id' | 'kind' | 'content' | 'points' | 'multiple_correct'> & {
      choices: Array<{ id: string; content: string }>
    }
  >
  answers: Record<string, QuizAnswerState>
}

interface GetQuizQuestion {
  id: string
  kind: string
  content: string
  points: number
  multiple_correct: boolean
  selected_choice_ids: string[] | null
  tf_answers: Record<string, boolean> | null
  text_answer: string | null
  choices: Array<{ id: string; content: string }>
}

interface GetQuizResult {
  submission_id: string
  assignment_id: string
  title: string
  shuffle: boolean
  time_limit_minutes: number | null
  started_at: string
  status: SubmissionStatus
  questions: GetQuizQuestion[]
}

export async function getQuizForTaking(submissionId: string): Promise<QuizForTaking | null> {
  const quiz = check(await supabase.rpc('get_quiz', { p_submission_id: submissionId })) as GetQuizResult | null
  if (!quiz) return null

  const assignment = check(
    await supabase
      .from('assignments')
      .select('id, title, shuffle, time_limit_minutes, allow_late, due_at')
      .eq('id', quiz.assignment_id)
      .maybeSingle(),
  ) as Pick<Assignment, 'id' | 'title' | 'shuffle' | 'time_limit_minutes' | 'allow_late' | 'due_at'> | null
  if (!assignment) return null

  return {
    submission: { id: quiz.submission_id, status: quiz.status, started_at: quiz.started_at },
    assignment: { ...assignment, max_score: sumPoints(quiz.questions) },
    questions: quiz.questions.map((q) => ({
      id: q.id,
      kind: (q.kind || 'multiple_choice') as QuestionKind,
      content: q.content,
      points: q.points,
      multiple_correct: q.multiple_correct,
      choices: q.choices ?? [],
    })),
    answers: Object.fromEntries(
      quiz.questions.map((q) => [
        q.id,
        {
          selected_choice_ids: q.selected_choice_ids ?? [],
          tf_answers: q.tf_answers ?? {},
          text_answer: q.text_answer ?? '',
        },
      ]),
    ),
  }
}

export type AnswerPayload = {
  selected_choice_ids?: string[]
  tf_answers?: Record<string, boolean>
  text_answer?: string
}

export async function saveAnswer(submissionId: string, questionId: string, data: AnswerPayload): Promise<void> {
  check(
    await supabase
      .from('answers')
      .upsert(
        { submission_id: submissionId, question_id: questionId, ...data },
        { onConflict: 'submission_id,question_id' },
      ),
  )
}

// ------------------------------------------------------------------ xem lại bài

export interface QuizReview {
  submission_id: string
  attempt_no: number
  score: number | null
  max_score: number | null
  status: SubmissionStatus
  submitted_at: string | null
  reveal: boolean
  show_answers: ShowAnswersMode
  due_at: string
  questions: Array<{
    id: string
    kind: QuestionKind
    order_index: number
    content: string
    points: number
    points_awarded: number | null
    multiple_correct: boolean
    selected: string[]
    tf_answers: Record<string, boolean> | null
    text_answer: string | null
    correct: boolean | null
    choices: Array<{ id: string; content: string; is_correct: boolean | null }>
    accepted_answers: string[]
    explanation: string | null
  }>
}


export async function getQuizReview(submissionId: string): Promise<QuizReview> {
  const res = await supabase.rpc('get_quiz_review', { p_submission_id: submissionId })
  const r = check(res) as {
    submission_id: string
    attempt_no: number
    score: number | null
    max_score: number | null
    status: SubmissionStatus
    submitted_at: string | null
    reveal: boolean
    show_answers: ShowAnswersMode
    due_at: string
    questions: Array<{
      id: string
      kind: string
      order_index: number
      content: string
      points: number
      points_awarded: number | null
      multiple_correct: boolean
      selected_choice_ids: string[]
      tf_answers: Record<string, boolean> | null
      text_answer: string | null
      correct: boolean | null
      explanation: string | null
      accepted_answers: string[]
      choices: Array<{ id: string; content: string; is_correct: boolean | null }>
    }>
  }

  return {
    submission_id: r.submission_id,
    attempt_no: r.attempt_no,
    score: r.score,
    max_score: r.max_score,
    status: r.status,
    submitted_at: r.submitted_at,
    reveal: r.reveal,
    show_answers: r.show_answers,
    due_at: r.due_at,
    questions: (r.questions ?? []).map((q, i) => ({
      id: q.id,
      kind: (q.kind || 'multiple_choice') as QuestionKind,
      order_index: q.order_index ?? i,
      content: q.content,
      points: q.points,
      points_awarded: q.points_awarded,
      multiple_correct: q.multiple_correct,
      selected: Array.isArray(q.selected_choice_ids) ? q.selected_choice_ids : [],
      tf_answers: q.tf_answers,
      text_answer: q.text_answer,
      correct: q.correct,
      choices: (q.choices ?? []).map((c) => ({ id: c.id, content: c.content, is_correct: c.is_correct ?? null })),
      accepted_answers: q.accepted_answers ?? [],
      explanation: q.explanation,
    })),
  }
}

// ------------------------------------------------------------------ file đính kèm bài tập

const AF_COLUMNS = 'id, assignment_id, storage_path, file_name, size, created_at'

export async function listAssignmentFiles(assignmentId: string): Promise<AssignmentFile[]> {
  return check(
    await supabase
      .from('assignment_files')
      .select(AF_COLUMNS)
      .eq('assignment_id', assignmentId)
      .order('created_at'),
  ) as AssignmentFile[]
}

export async function uploadAssignmentFile(
  classId: string,
  assignmentId: string,
  file: File,
): Promise<AssignmentFile> {
  const path = `${classId}/${assignmentId}/${Date.now()}_${file.name}`
  const { error: uploadError } = await supabase.storage
    .from('assignment-files')
    .upload(path, file)
  if (uploadError) throw uploadError

  return check(
    await supabase
      .from('assignment_files')
      .insert({ assignment_id: assignmentId, storage_path: path, file_name: file.name, size: file.size })
      .select(AF_COLUMNS)
      .single(),
  ) as AssignmentFile
}

export async function deleteAssignmentFile(fileId: string, storagePath: string): Promise<void> {
  await supabase.storage.from('assignment-files').remove([storagePath])
  check(await supabase.from('assignment_files').delete().eq('id', fileId))
}

export async function getAssignmentFileSignedUrl(storagePath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from('assignment-files')
    .createSignedUrl(storagePath, 3600)
  if (error) throw error
  return data.signedUrl
}
