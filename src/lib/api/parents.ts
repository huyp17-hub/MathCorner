import { FriendlyError } from '../errors'
import { supabase } from '../supabase'
import type { AttendanceStatus } from '../types'

function check<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw result.error
  return result.data
}

// ---------------------------------------------------------------- liên kết con

export interface ParentChild {
  student_id: string
  full_name: string
  student_code: string | null
}

export async function getMyChildren(): Promise<ParentChild[]> {
  const res = await supabase.rpc('parent_children')
  return check(res) as ParentChild[]
}

export interface LinkResult {
  ok: boolean
  message: string
  student_id?: string
}

export async function linkParent(code: string): Promise<LinkResult> {
  const res = await supabase.rpc('link_parent', { p_code: code.trim().toUpperCase() })
  if (res.error) {
    const msg = (res.error as { message?: string }).message ?? ''
    if (msg.includes('rate_limit') || msg.includes('locked'))
      throw new FriendlyError('Nhập sai quá nhiều lần, vui lòng thử lại sau 15 phút.')
    throw res.error
  }
  return res.data as LinkResult
}

export async function unlinkChild(studentId: string): Promise<void> {
  const uid = (await supabase.auth.getUser()).data.user?.id
  if (!uid) throw new FriendlyError('Chưa đăng nhập.')
  check(
    await supabase.from('parent_links').delete().eq('parent_id', uid).eq('student_id', studentId),
  )
}

// ---------------------------------------------------------------- bài tập con

export interface ChildAssignment {
  assignment_id: string
  class_id: string
  class_name: string
  title: string
  type: 'quiz' | 'essay'
  due_at: string
  status: string | null
  is_late: boolean
  is_overdue: boolean
  score: number | null
  max_score: number | null
  teacher_comment: string | null
  submitted_at: string | null
}

export async function getChildAssignments(studentId: string): Promise<ChildAssignment[]> {
  const res = await supabase.rpc('parent_child_assignments', { p_student_id: studentId })
  return check(res) as ChildAssignment[]
}

// ---------------------------------------------------------------- điểm danh con

export interface ChildAttendanceRecord {
  status: AttendanceStatus
  note: string | null
  session_date: string
  session_period: string | null
  session_note: string | null
  class_name: string
  class_id: string
}

export async function getChildAttendance(studentId: string): Promise<ChildAttendanceRecord[]> {
  const rows = check(
    await supabase
      .from('attendance')
      .select(
        'status, note, session:class_sessions!inner(date, period, note, class:classes!inner(id, name))',
      )
      .eq('student_id', studentId)
      .order('session(date)', { ascending: false } as never),
  ) as unknown as Array<{
    status: AttendanceStatus
    note: string | null
    session: {
      date: string
      period: string | null
      note: string | null
      class: { id: string; name: string }
    }
  }>
  return rows.map((r) => ({
    status: r.status,
    note: r.note,
    session_date: r.session.date,
    session_period: r.session.period,
    session_note: r.session.note,
    class_name: r.session.class.name,
    class_id: r.session.class.id,
  }))
}

// ---------------------------------------------------------------- học phí con

export interface ChildTuitionRow {
  student_id: string
  full_name: string
  student_code: string | null
  billing_mode: 'package' | 'per_session'
  sessions_in_month: number
  absent_in_month: number
  sessions_used_total: number
  sessions_purchased: number
  sessions_remaining: number
  amount_due_month: number
  amount_total: number
  paid_month: number
  paid_total: number
  balance: number
  low_sessions: boolean
}

export async function getChildTuition(
  classId: string,
  month?: string,
): Promise<ChildTuitionRow[]> {
  const params: Record<string, unknown> = { p_class_id: classId }
  if (month) params.p_month = month
  const res = await supabase.rpc('tuition_summary', params)
  return check(res) as ChildTuitionRow[]
}

// ---------------------------------------------------------------- lớp của con

export interface ChildClass {
  id: string
  name: string
  subject: string | null
  school_year: string | null
}

export async function getChildClasses(studentId: string): Promise<ChildClass[]> {
  const rows = check(
    await supabase
      .from('class_members')
      .select('class:classes!inner(id, name, subject, school_year)')
      .eq('student_id', studentId),
  ) as unknown as Array<{ class: ChildClass }>
  return rows.map((r) => r.class)
}

// ---------------------------------------------------------------- giáo viên: mã phụ huynh

export interface StudentParentCode {
  student_id: string
  full_name: string
  student_code: string | null
  parent_code: string
}

export async function getParentCodes(classId: string): Promise<StudentParentCode[]> {
  const rows = check(
    await supabase
      .from('class_members')
      .select(
        'student:profiles!inner(id, full_name, student_code), code:student_parent_codes!inner(code)',
      )
      .eq('class_id', classId),
  ) as unknown as Array<{
    student: { id: string; full_name: string; student_code: string | null }
    code: { code: string }
  }>
  return rows
    .map((r) => ({
      student_id: r.student.id,
      full_name: r.student.full_name,
      student_code: r.student.student_code,
      parent_code: r.code.code,
    }))
    .sort((a, b) => a.full_name.localeCompare(b.full_name, 'vi'))
}

export async function regenerateParentCode(studentId: string): Promise<string> {
  const res = await supabase.rpc('regenerate_parent_code', { p_student_id: studentId })
  return check(res) as string
}

export async function getLinkedParents(studentId: string): Promise<Array<{ parent_id: string; full_name: string; phone: string | null; created_at: string }>> {
  const rows = check(
    await supabase
      .from('parent_links')
      .select('parent_id, created_at, parent:profiles!parent_links_parent_id_fkey(full_name, phone)')
      .eq('student_id', studentId),
  ) as unknown as Array<{
    parent_id: string
    created_at: string
    parent: { full_name: string; phone: string | null }
  }>
  return rows.map((r) => ({
    parent_id: r.parent_id,
    full_name: r.parent.full_name,
    phone: r.parent.phone,
    created_at: r.created_at,
  }))
}
