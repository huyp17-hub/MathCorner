import { z } from 'zod'
import type { AssignmentInput, AssignmentView, QuestionDraft, TeacherQuestion } from './api/assignments'
import { dayjs, fromDatetimeLocal, toDatetimeLocal, VN_TZ } from './date'
import type { QuestionKind } from './types'

const DECIMAL_RE = /^\d{1,4}([.,]\d{1,2})?$/

export function parseDecimal(s: string): number {
  return Number(s.trim().replace(',', '.'))
}

/** Các ô trống [[1]], [[2]]… xuất hiện trong nội dung câu kéo thả. Trả về danh sách số ô (duy nhất, tăng dần). */
export function parseBlanks(content: string): number[] {
  const nums = new Set<number>()
  for (const m of content.matchAll(/\[\[(\d+)\]\]/g)) nums.add(Number(m[1]))
  return [...nums].sort((a, b) => a - b)
}

const choiceSchema = z.object({
  content: z.string().trim().min(1, 'Nhập nội dung').max(1000, 'Nội dung quá dài'),
  is_correct: z.boolean(),
})

const dragChoiceSchema = z.object({
  content: z.string().trim().min(1, 'Nhập nội dung phương án').max(1000, 'Nội dung quá dài'),
  /** '' = phương án nhiễu; '1'..'n' = đúng cho ô tương ứng */
  blank_no: z.string(),
})

const questionSchema = z
  .object({
    kind: z.enum(['multiple_choice', 'true_false', 'short_answer', 'drag_drop']),
    content: z.string().trim().min(1, 'Nhập nội dung câu hỏi').max(5000, 'Câu hỏi quá dài'),
    points: z.string().trim().regex(DECIMAL_RE, 'Điểm không hợp lệ (VD: 1 hoặc 0,5)'),
    explanation: z.string().max(5000, 'Lời giải quá dài'),
    multiple_correct: z.boolean(),
    choices: z.array(choiceSchema).max(10, 'Tối đa 10 phương án'),
    answers: z.array(z.object({ value: z.string().trim().max(200, 'Đáp án quá dài') })).max(10),
    dragChoices: z.array(dragChoiceSchema).max(12),
  })
  .superRefine((q, ctx) => {
    if (q.kind === 'multiple_choice') {
      if (q.choices.length < 2) ctx.addIssue({ code: 'custom', path: ['choices'], message: 'Cần ít nhất 2 đáp án' })
      const n = q.choices.filter((c) => c.is_correct).length
      if (n === 0) ctx.addIssue({ code: 'custom', path: ['choices'], message: 'Chọn đáp án đúng cho câu này' })
      else if (!q.multiple_correct && n > 1)
        ctx.addIssue({ code: 'custom', path: ['choices'], message: 'Câu một đáp án chỉ được có 1 đáp án đúng' })
    } else if (q.kind === 'true_false') {
      if (q.choices.length < 1) ctx.addIssue({ code: 'custom', path: ['choices'], message: 'Cần ít nhất 1 ý' })
    } else if (q.kind === 'short_answer') {
      if (q.answers.filter((a) => a.value.trim()).length === 0)
        ctx.addIssue({ code: 'custom', path: ['answers'], message: 'Nhập ít nhất một đáp án chấp nhận' })
    } else if (q.kind === 'drag_drop') {
      const blanks = parseBlanks(q.content)
      if (blanks.length === 0)
        ctx.addIssue({ code: 'custom', path: ['content'], message: 'Thêm ít nhất một ô trống dạng [[1]], [[2]]…' })
      if (q.dragChoices.length < blanks.length)
        ctx.addIssue({ code: 'custom', path: ['dragChoices'], message: 'Số phương án đúng ít hơn số ô trống' })
      for (const b of blanks) {
        const filled = q.dragChoices.filter((c) => c.blank_no === String(b)).length
        if (filled !== 1)
          ctx.addIssue({ code: 'custom', path: ['dragChoices'], message: `Ô [[${b}]] cần đúng một phương án` })
      }
      for (const c of q.dragChoices) {
        if (c.blank_no !== '' && !blanks.includes(Number(c.blank_no)))
          ctx.addIssue({ code: 'custom', path: ['dragChoices'], message: `Ô ${c.blank_no} không có trong nội dung` })
      }
    }
  })

export const assignmentFormSchema = z
  .object({
    title: z.string().trim().min(1, 'Nhập tiêu đề').max(200, 'Tiêu đề quá dài'),
    description: z.string().max(5000, 'Mô tả quá dài'),
    type: z.enum(['quiz', 'essay']),
    open_at: z.string().min(1, 'Chọn thời gian mở'),
    due_at: z.string().min(1, 'Chọn hạn nộp'),
    allow_late: z.boolean(),
    time_limit: z.string().trim().regex(/^$|^\d{1,3}$/, 'Nhập số phút (1–600) hoặc để trống'),
    max_attempts: z.string().trim().regex(/^\d{1,3}$/, 'Nhập số lần (1–100)'),
    shuffle: z.boolean(),
    show_answers: z.enum(['after_submit', 'after_due', 'never']),
    max_score: z.string().trim().regex(DECIMAL_RE, 'Điểm tối đa không hợp lệ'),
    questions: z.array(questionSchema),
  })
  .superRefine((v, ctx) => {
    if (v.open_at && v.due_at && !dayjs(v.due_at).isAfter(dayjs(v.open_at)))
      ctx.addIssue({ code: 'custom', path: ['due_at'], message: 'Hạn nộp phải sau thời gian mở' })
    if (v.type === 'quiz') {
      const t = v.time_limit ? Number(v.time_limit) : null
      if (t !== null && (t < 1 || t > 600))
        ctx.addIssue({ code: 'custom', path: ['time_limit'], message: 'Thời gian làm bài từ 1 đến 600 phút' })
      const m = Number(v.max_attempts)
      if (m < 1 || m > 100) ctx.addIssue({ code: 'custom', path: ['max_attempts'], message: 'Số lần làm từ 1 đến 100' })
      if (v.questions.length === 0)
        ctx.addIssue({ code: 'custom', path: ['questions'], message: 'Đề cần ít nhất một câu hỏi' })
    } else if (!(parseDecimal(v.max_score) > 0)) {
      ctx.addIssue({ code: 'custom', path: ['max_score'], message: 'Điểm tối đa phải lớn hơn 0' })
    }
  })

export type AssignmentFormValues = z.infer<typeof assignmentFormSchema>
export type QuestionFormValues = AssignmentFormValues['questions'][number]

/** Điểm mặc định theo loại câu (đề thường, thang THPT). */
const DEFAULT_POINTS: Record<QuestionKind, string> = {
  multiple_choice: '0,25',
  true_false: '1',
  short_answer: '0,5',
  drag_drop: '1',
}

export function emptyQuestion(kind: QuestionKind = 'multiple_choice'): QuestionFormValues {
  const base = {
    kind,
    content: kind === 'drag_drop' ? 'Điền vào chỗ trống: [[1]]' : '',
    points: DEFAULT_POINTS[kind],
    explanation: '',
    multiple_correct: false,
    choices: [] as QuestionFormValues['choices'],
    answers: [] as QuestionFormValues['answers'],
    dragChoices: [] as QuestionFormValues['dragChoices'],
  }
  if (kind === 'multiple_choice') {
    base.choices = [
      { content: '', is_correct: true },
      { content: '', is_correct: false },
      { content: '', is_correct: false },
      { content: '', is_correct: false },
    ]
  } else if (kind === 'true_false') {
    base.choices = [
      { content: '', is_correct: true },
      { content: '', is_correct: false },
      { content: '', is_correct: true },
      { content: '', is_correct: false },
    ]
  } else if (kind === 'short_answer') {
    base.answers = [{ value: '' }]
  } else if (kind === 'drag_drop') {
    base.dragChoices = [
      { content: '', blank_no: '1' },
      { content: '', blank_no: '' },
    ]
  }
  return base
}

/** Giá trị mặc định khi tạo bài mới: mở ngay, hạn 23:59 sau 7 ngày */
export function newAssignmentDefaults(type: 'quiz' | 'essay' = 'quiz'): AssignmentFormValues {
  const now = dayjs().tz(VN_TZ)
  return {
    title: '',
    description: '',
    type,
    open_at: now.format('YYYY-MM-DDTHH:mm'),
    due_at: now.add(7, 'day').hour(23).minute(59).format('YYYY-MM-DDTHH:mm'),
    allow_late: false,
    time_limit: type === 'quiz' ? '15' : '',
    max_attempts: '1',
    shuffle: false,
    show_answers: 'after_due',
    max_score: '10',
    questions: type === 'quiz' ? [emptyQuestion('multiple_choice')] : [],
  }
}

export function assignmentToForm(a: AssignmentView, questions: TeacherQuestion[]): AssignmentFormValues {
  return {
    title: a.title,
    description: a.description ?? '',
    type: a.type,
    open_at: toDatetimeLocal(a.open_at),
    due_at: toDatetimeLocal(a.due_at),
    allow_late: a.allow_late,
    time_limit: a.time_limit_minutes ? String(a.time_limit_minutes) : '',
    max_attempts: String(a.max_attempts),
    shuffle: a.shuffle,
    show_answers: a.show_answers,
    max_score: a.max_score != null ? String(a.max_score).replace('.', ',') : '10',
    questions: questions.map((q) => ({
      kind: q.kind,
      content: q.content,
      points: String(Number(q.points)).replace('.', ','),
      explanation: q.explanation ?? '',
      multiple_correct: q.multiple_correct,
      choices:
        q.kind === 'multiple_choice' || q.kind === 'true_false'
          ? q.choices.map((c) => ({ content: c.content, is_correct: c.is_correct }))
          : [],
      answers: q.kind === 'short_answer' ? (q.answer_keys ?? []).map((v) => ({ value: v })) : [],
      dragChoices:
        q.kind === 'drag_drop'
          ? q.choices.map((c) => ({ content: c.content, blank_no: c.blank_no != null ? String(c.blank_no) : '' }))
          : [],
    })),
  }
}

export function formToAssignmentInput(v: AssignmentFormValues): AssignmentInput {
  const quiz = v.type === 'quiz'
  return {
    title: v.title.trim(),
    description: v.description.trim() || null,
    type: v.type,
    open_at: fromDatetimeLocal(v.open_at),
    due_at: fromDatetimeLocal(v.due_at),
    allow_late: v.allow_late,
    time_limit_minutes: quiz && v.time_limit ? Number(v.time_limit) : null,
    max_attempts: quiz ? Number(v.max_attempts) : 1,
    shuffle: quiz ? v.shuffle : false,
    show_answers: quiz ? v.show_answers : 'never',
  }
}

export function formToQuestionDrafts(v: AssignmentFormValues): QuestionDraft[] {
  return v.questions.map((q) => {
    const common = {
      kind: q.kind,
      content: q.content.trim(),
      points: parseDecimal(q.points),
      explanation: q.explanation.trim() || null,
      multiple_correct: q.kind === 'multiple_choice' ? q.multiple_correct : false,
    }
    if (q.kind === 'multiple_choice' || q.kind === 'true_false') {
      return {
        ...common,
        choices: q.choices.map((c) => ({ content: c.content.trim(), is_correct: c.is_correct, blank_no: null })),
        answers: [],
      }
    }
    if (q.kind === 'short_answer') {
      return { ...common, choices: [], answers: q.answers.map((a) => a.value.trim()).filter(Boolean) }
    }
    // drag_drop
    return {
      ...common,
      choices: q.dragChoices.map((c) => ({
        content: c.content.trim(),
        is_correct: false,
        blank_no: c.blank_no === '' ? null : Number(c.blank_no),
      })),
      answers: [],
    }
  })
}
