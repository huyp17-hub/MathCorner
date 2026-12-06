// "Database" của chế độ demo: lưu trong localStorage, kèm mô phỏng gần đúng các policy RLS.
// CHỈ dùng để xem giao diện — quyền thật nằm ở supabase/migrations và được kiểm chứng bằng `npm run test:db`.
import { buildSeed, type Db, type Row, type TableName } from './data'

const DB_KEY = 'web-lam-bai:demo-db:v1'
const USER_KEY = 'web-lam-bai:demo-user:v1'

let db: Db | null = null

export function getDb(): Db {
  if (!db) {
    try {
      const raw = localStorage.getItem(DB_KEY)
      db = raw ? (JSON.parse(raw) as Db) : null
    } catch {
      db = null
    }
    if (!db) {
      db = buildSeed()
      saveDb()
    }
  }
  return db
}

export function saveDb() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db))
  } catch {
    /* hết dung lượng / chế độ riêng tư: vẫn chạy trong bộ nhớ */
  }
}

export function resetDemo() {
  try {
    localStorage.removeItem(DB_KEY)
    localStorage.removeItem(USER_KEY)
  } catch {
    /* ignore */
  }
  db = null
}

export function getCurrentUserId(): string | null {
  try {
    return localStorage.getItem(USER_KEY)
  } catch {
    return memoryUser
  }
}
let memoryUser: string | null = null
export function setCurrentUserId(id: string | null) {
  memoryUser = id
  try {
    if (id) localStorage.setItem(USER_KEY, id)
    else localStorage.removeItem(USER_KEY)
  } catch {
    /* ignore */
  }
}

export function currentUser(): Row | null {
  const id = getCurrentUserId()
  return id ? (getDb().profiles.find((p) => p.id === id) ?? null) : null
}

// ------------------------------------------------------------------ khoá ngoại (cho embed)

export const FKS: Array<{ table: TableName; column: string; ref: TableName }> = [
  { table: 'classes', column: 'teacher_id', ref: 'profiles' },
  { table: 'class_members', column: 'class_id', ref: 'classes' },
  { table: 'class_members', column: 'student_id', ref: 'profiles' },
  { table: 'parent_links', column: 'parent_id', ref: 'profiles' },
  { table: 'parent_links', column: 'student_id', ref: 'profiles' },
  { table: 'assignments', column: 'class_id', ref: 'classes' },
  { table: 'questions', column: 'assignment_id', ref: 'assignments' },
  { table: 'choices', column: 'question_id', ref: 'questions' },
  { table: 'submissions', column: 'assignment_id', ref: 'assignments' },
  { table: 'submissions', column: 'student_id', ref: 'profiles' },
  { table: 'answers', column: 'submission_id', ref: 'submissions' },
  { table: 'answers', column: 'question_id', ref: 'questions' },
  { table: 'submission_files', column: 'submission_id', ref: 'submissions' },
  { table: 'sessions', column: 'class_id', ref: 'classes' },
  { table: 'attendance', column: 'session_id', ref: 'sessions' },
  { table: 'attendance', column: 'student_id', ref: 'profiles' },
]

// ------------------------------------------------------------------ helper quan hệ

const byId = (t: TableName, id: unknown) => getDb()[t].find((r) => r.id === id)

export function classOfAssignment(assignmentId: unknown) {
  return byId('assignments', assignmentId)?.class_id
}
export function isTeacherOfClass(uid: string, classId: unknown) {
  return byId('classes', classId)?.teacher_id === uid
}
export function memberClassIds(uid: string): Set<unknown> {
  const d = getDb()
  const live = new Set(d.classes.filter((c) => !c.deleted_at).map((c) => c.id))
  return new Set(d.class_members.filter((m) => m.student_id === uid && live.has(m.class_id)).map((m) => m.class_id))
}
export function childIds(parentId: string): Set<unknown> {
  return new Set(getDb().parent_links.filter((l) => l.parent_id === parentId).map((l) => l.student_id))
}
function childClassIds(parentId: string): Set<unknown> {
  const out = new Set<unknown>()
  for (const c of childIds(parentId)) for (const id of memberClassIds(c as string)) out.add(id)
  return out
}
function teacherStudentIds(uid: string): Set<unknown> {
  const d = getDb()
  const mine = new Set(d.classes.filter((c) => c.teacher_id === uid).map((c) => c.id))
  return new Set(d.class_members.filter((m) => mine.has(m.class_id)).map((m) => m.student_id))
}
export function hasStarted(uid: string, assignmentId: unknown) {
  return getDb().submissions.some((s) => s.assignment_id === assignmentId && s.student_id === uid)
}
export function studentCanSeeAssignment(uid: string, a: Row | undefined) {
  return !!a && !a.deleted_at && new Date(a.open_at as string) <= new Date() && memberClassIds(uid).has(a.class_id)
}

// ------------------------------------------------------------------ mô phỏng RLS (SELECT)

/** Dòng này có được người dùng hiện tại thấy không (gần đúng policy thật) */
export function canSee(table: TableName | 'choices_public' | 'parent_submission_summary', row: Row): boolean {
  const u = currentUser()
  if (!u) return false
  const uid = u.id as string
  const role = u.role
  const d = getDb()

  if (role === 'teacher') {
    switch (table) {
      case 'profiles': {
        if (row.id === uid) return true
        const studs = teacherStudentIds(uid)
        return studs.has(row.id) || d.parent_links.some((l) => l.parent_id === row.id && studs.has(l.student_id))
      }
      case 'classes':
        return row.teacher_id === uid
      case 'class_members':
      case 'sessions':
        return isTeacherOfClass(uid, row.class_id)
      case 'parent_links':
        return teacherStudentIds(uid).has(row.student_id)
      case 'assignments':
        return isTeacherOfClass(uid, row.class_id)
      case 'questions':
        return isTeacherOfClass(uid, classOfAssignment(row.assignment_id))
      case 'choices':
      case 'choices_public':
        return isTeacherOfClass(uid, classOfAssignment(byId('questions', row.question_id)?.assignment_id))
      case 'submissions':
        return isTeacherOfClass(uid, classOfAssignment(row.assignment_id))
      case 'answers':
      case 'submission_files':
        return isTeacherOfClass(uid, classOfAssignment(byId('submissions', row.submission_id)?.assignment_id))
      case 'attendance':
        return isTeacherOfClass(uid, byId('sessions', row.session_id)?.class_id)
      default:
        return false
    }
  }

  if (role === 'student') {
    const classes = memberClassIds(uid)
    switch (table) {
      case 'profiles':
        return row.id === uid || d.classes.some((c) => c.teacher_id === row.id && classes.has(c.id))
      case 'classes':
        return classes.has(row.id)
      case 'class_members':
        return row.student_id === uid
      case 'parent_links':
        return row.student_id === uid
      case 'assignments':
        return studentCanSeeAssignment(uid, row)
      case 'questions':
        return studentCanSeeAssignment(uid, byId('assignments', row.assignment_id)) && hasStarted(uid, row.assignment_id)
      case 'choices_public': {
        const q = byId('questions', row.question_id)
        return !!q && studentCanSeeAssignment(uid, byId('assignments', q.assignment_id)) && hasStarted(uid, q.assignment_id)
      }
      case 'submissions':
        return row.student_id === uid
      case 'answers':
      case 'submission_files':
        return byId('submissions', row.submission_id)?.student_id === uid
      case 'sessions':
        return classes.has(row.class_id)
      case 'attendance':
        return row.student_id === uid
      default:
        return false // choices, parent_submission_summary
    }
  }

  if (role === 'parent') {
    const kids = childIds(uid)
    const classes = childClassIds(uid)
    switch (table) {
      case 'profiles':
        return row.id === uid || kids.has(row.id) || d.classes.some((c) => c.teacher_id === row.id && classes.has(c.id))
      case 'classes':
        return classes.has(row.id)
      case 'class_members':
        return kids.has(row.student_id)
      case 'parent_links':
        return row.parent_id === uid
      case 'assignments':
        return !row.deleted_at && new Date(row.open_at as string) <= new Date() && classes.has(row.class_id)
      case 'sessions':
        return classes.has(row.class_id)
      case 'attendance':
        return kids.has(row.student_id)
      case 'parent_submission_summary':
        return kids.has(row.student_id) && !byId('assignments', row.assignment_id)?.deleted_at
      default:
        return false // questions, choices, submissions, answers, files
    }
  }
  return false
}

/** Bảng ảo (view) → nguồn dữ liệu */
export function tableRows(table: string): Row[] {
  const d = getDb()
  if (table === 'choices_public') {
    return d.choices.map(({ id, question_id, order_index, content }) => ({ id, question_id, order_index, content }))
  }
  if (table === 'parent_submission_summary') {
    return d.submissions.map(({ id, assignment_id, student_id, attempt_no, submitted_at, status, score, teacher_comment }) => ({
      id,
      assignment_id,
      student_id,
      attempt_no,
      submitted_at,
      status,
      score,
      teacher_comment,
    }))
  }
  return d[table as TableName] ?? []
}
