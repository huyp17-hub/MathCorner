// Kiểu dùng trong app, khớp DB thật (xem src/lib/database.types.ts sinh từ Supabase).
// Giữ các alias gọn ở đây cho tiện; không gắn generic Database vào client để query linh hoạt.

export type Role = 'teacher' | 'student' | 'parent'
export type AssignmentType = 'quiz' | 'essay'
export type ExamFormat = 'standard' | 'tsa'
export type ShowAnswersMode = 'after_submit' | 'after_due' | 'never'
export type SubmissionStatus = 'in_progress' | 'submitted' | 'graded'
export type AttendanceStatus = 'present' | 'excused' | 'absent' | 'late'
export type QuestionKind = 'multiple_choice' | 'true_false' | 'short_answer' | 'drag_drop'

export const ROLES: Role[] = ['teacher', 'student', 'parent']

export const ROLE_LABELS: Record<Role, string> = {
  teacher: 'Giáo viên',
  student: 'Học sinh',
  parent: 'Phụ huynh',
}

/** Nhãn trạng thái bài nộp. "Nộp muộn" suy ra từ cờ is_late, xem submissionLabel(). */
export const SUBMISSION_STATUS_LABELS: Record<SubmissionStatus | 'not_started', string> = {
  not_started: 'Chưa làm',
  in_progress: 'Đang làm',
  submitted: 'Đã nộp',
  graded: 'Đã chấm',
}

/** Nhãn hiển thị có tính tới nộp muộn. */
export function submissionLabel(status: SubmissionStatus | 'not_started', isLate = false): string {
  if (isLate && (status === 'submitted' || status === 'graded')) return 'Nộp muộn'
  return SUBMISSION_STATUS_LABELS[status]
}

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: 'Có mặt',
  excused: 'Vắng có phép',
  absent: 'Vắng không phép',
  late: 'Đi muộn',
}

export const QUESTION_KIND_LABELS: Record<QuestionKind, string> = {
  multiple_choice: 'Nhiều lựa chọn',
  true_false: 'Đúng/Sai',
  short_answer: 'Trả lời ngắn',
  drag_drop: 'Kéo thả',
}

/** Các cột đọc được của profiles. Lưu ý: DB thật KHÔNG có cột email (email ở auth.users). */
export const PROFILE_COLUMNS = 'id, full_name, role, student_code, phone, avatar_url, date_of_birth, note, created_at'

export interface Profile {
  id: string
  full_name: string
  role: Role
  student_code: string | null
  phone: string | null
  avatar_url: string | null
  date_of_birth: string | null
  note: string | null
  created_at: string
}

export interface ParentLink {
  parent_id: string
  student_id: string
  created_at: string
}

export interface ClassRow {
  id: string
  teacher_id: string
  name: string
  subject: string | null
  school_year: string | null
  join_code: string
  created_at: string
}

export interface ClassMember {
  class_id: string
  student_id: string
  joined_at: string
}

export interface Assignment {
  id: string
  class_id: string
  title: string
  description: string | null
  type: AssignmentType
  exam_format: ExamFormat
  open_at: string
  due_at: string
  allow_late: boolean
  allow_pause: boolean
  time_limit_minutes: number | null
  max_attempts: number
  shuffle: boolean
  show_answers: ShowAnswersMode
  created_at: string
}

export interface ExamSection {
  id: string
  assignment_id: string
  order_index: number
  title: string
  time_limit_minutes: number | null
}

export interface QuestionGroup {
  id: string
  assignment_id: string
  section_id: string | null
  order_index: number
  title: string | null
  content: string
}

export interface Question {
  id: string
  assignment_id: string
  section_id: string | null
  group_id: string | null
  order_index: number
  kind: QuestionKind
  content: string
  points: number
  multiple_correct: boolean
}

/** Bảng choices — chỉ giáo viên đọc trực tiếp. Học sinh lấy đề qua RPC get_quiz (không có is_correct). */
export interface Choice {
  id: string
  question_id: string
  order_index: number
  content: string
  is_correct: boolean
  /** Với drag_drop: số ô trống mà phương án này đúng (null = nhiễu). */
  blank_no: number | null
}

export interface Submission {
  id: string
  assignment_id: string
  student_id: string
  attempt_no: number
  started_at: string
  submitted_at: string | null
  status: SubmissionStatus
  is_late: boolean
  score: number | null
  max_score: number | null
  teacher_comment: string | null
  essay_text: string | null
  graded_at: string | null
  paused_at: string | null
  paused_seconds: number
}

export interface Answer {
  id: string
  submission_id: string
  question_id: string
  selected_choice_ids: string[]
  tf_answers: Record<string, boolean> | null
  text_answer: string | null
  blank_answers: Record<string, string> | null
  flagged: boolean
  time_spent_seconds: number
  points_awarded: number | null
}

export interface SubmissionFile {
  id: string
  submission_id: string
  storage_path: string
  file_name: string
  size: number
  created_at: string
}

export interface Session {
  id: string
  class_id: string
  /** yyyy-MM-dd */
  date: string
  period: string | null
  note: string | null
  created_at: string
}

export interface Attendance {
  session_id: string
  student_id: string
  status: AttendanceStatus
  note: string | null
}

export interface Lesson {
  id: string
  class_id: string
  topic: string
  title: string
  description: string | null
  position: number
  published: boolean
  created_at: string
  updated_at: string
}

export interface LessonFile {
  id: string
  lesson_id: string
  kind: string
  storage_path: string | null
  url: string | null
  file_name: string
  mime_type: string | null
  size_bytes: number | null
  position: number
  created_at: string
}

export interface AssignmentFile {
  id: string
  assignment_id: string
  storage_path: string
  file_name: string
  size: number
  created_at: string
}

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as string[]).includes(value)
}
