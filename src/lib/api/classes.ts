import { FunctionsHttpError } from '@supabase/supabase-js'
import { FriendlyError } from '../errors'
import { supabase } from '../supabase'
import type { ClassRow, Profile } from '../types'

export interface ClassWithCount extends ClassRow {
  student_count: number
}

export interface ClassInput {
  name: string
  subject: string | null
  school_year: string | null
}

export type ClassStudent = Pick<Profile, 'id' | 'full_name' | 'student_code' | 'avatar_url' | 'note'> & {
  joined_at: string
  /** Tài khoản đăng nhập suy ra từ mã HS cho tài khoản do giáo viên tạo ({mã}@hs.local); null nếu không rõ. */
  email: string | null
}

export interface StudentClass extends Pick<ClassRow, 'id' | 'name' | 'subject' | 'school_year'> {
  teacher_name: string | null
}

const CLASS_COLUMNS = 'id, teacher_id, name, subject, school_year, join_code, created_at'

/** Quy ước email tài khoản HS do giáo viên tạo (khớp Edge Function manage-students). */
export function managedLogin(studentCode: string | null): string | null {
  return studentCode ? `${studentCode.toLowerCase()}@hs.local` : null
}

/** Ném lỗi để useAsyncData / toFriendlyError xử lý */
function check<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw result.error
  return result.data
}

// ---------------------------------------------------------------- giáo viên

export async function listTeacherClasses(): Promise<ClassWithCount[]> {
  const rows = check(
    await supabase
      .from('classes')
      .select(`${CLASS_COLUMNS}, class_members(count)`)
      .order('created_at', { ascending: false }),
  ) as Array<ClassRow & { class_members: Array<{ count: number }> }>
  return rows.map(({ class_members, ...c }) => ({ ...c, student_count: class_members[0]?.count ?? 0 }))
}

export async function getClass(classId: string): Promise<ClassRow | null> {
  return check(
    await supabase.from('classes').select(CLASS_COLUMNS).eq('id', classId).maybeSingle(),
  ) as ClassRow | null
}

export async function createClass(input: ClassInput): Promise<ClassRow> {
  return check(await supabase.from('classes').insert(input).select(CLASS_COLUMNS).single()) as ClassRow
}

export async function updateClass(classId: string, input: ClassInput): Promise<ClassRow> {
  return check(
    await supabase.from('classes').update(input).eq('id', classId).select(CLASS_COLUMNS).single(),
  ) as ClassRow
}

/**
 * Xoá lớp. DB thật không có cột deleted_at nên đây là xoá thật (đã có hộp xác nhận ở UI).
 * Nếu lớp còn bài nộp, ràng buộc khoá ngoại ở DB sẽ chặn để không xoá cứng dữ liệu bài nộp.
 */
export async function deleteClass(classId: string): Promise<void> {
  const { error } = await supabase.from('classes').delete().eq('id', classId)
  if (error) {
    if (error.code === '23503') {
      throw new FriendlyError('Lớp đã có bài nộp hoặc dữ liệu liên quan nên không thể xoá.')
    }
    throw error
  }
}

export async function regenerateJoinCode(classId: string): Promise<string> {
  return check(await supabase.rpc('regenerate_join_code', { p_class_id: classId })) as string
}

export async function listClassStudents(classId: string): Promise<ClassStudent[]> {
  const rows = check(
    await supabase
      .from('class_members')
      .select('joined_at, student:profiles!inner(id, full_name, student_code, avatar_url, note)')
      .eq('class_id', classId),
  ) as unknown as Array<{
    joined_at: string
    student: Pick<Profile, 'id' | 'full_name' | 'student_code' | 'avatar_url' | 'note'>
  }>
  return rows
    .map((r) => ({ ...r.student, joined_at: r.joined_at, email: managedLogin(r.student.student_code) }))
    .sort((a, b) => sortVietnameseName(a.full_name, b.full_name))
}

export async function updateStudent(
  studentId: string,
  input: { full_name: string; student_code: string | null },
): Promise<void> {
  const rows = check(
    await supabase.from('profiles').update(input).eq('id', studentId).select('id'),
  ) as Array<{ id: string }>
  if (rows.length === 0) throw new Error('permission denied')
}

export async function removeStudentFromClass(classId: string, studentId: string): Promise<void> {
  check(await supabase.from('class_members').delete().eq('class_id', classId).eq('student_id', studentId))
}

// ------------------------------------------------- Edge Function manage-students

export interface CreatedStudent {
  full_name: string
  student_code: string | null
  login: string | null
  password: string | null
  status: 'created' | 'existing' | 'error'
  error?: 'invalid_name' | 'invalid_email' | 'email_taken_not_student' | 'create_failed'
}

const FUNCTION_ERRORS: Record<string, string> = {
  unauthorized: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  forbidden: 'Bạn không có quyền thực hiện thao tác này với lớp này.',
  too_many: 'Mỗi lần chỉ tạo tối đa 100 học sinh. Vui lòng chia nhỏ danh sách.',
  not_managed_account:
    'Tài khoản này dùng email riêng của học sinh. Học sinh tự đổi mật khẩu bằng email của mình.',
}

async function invokeManageStudents<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('manage-students', { body })
  if (error) {
    let code: string | undefined
    if (error instanceof FunctionsHttpError) {
      code = await error.context
        .json()
        .then((j: { error?: string }) => j.error)
        .catch(() => undefined)
    }
    throw new FriendlyError(
      (code && FUNCTION_ERRORS[code]) ||
        'Không thực hiện được. Vui lòng thử lại sau hoặc kiểm tra Edge Function "manage-students" đã được deploy.',
    )
  }
  return data as T
}

export async function createStudentAccounts(
  classId: string,
  students: Array<{ full_name: string; student_code: string | null; email: string | null }>,
): Promise<CreatedStudent[]> {
  const res = await invokeManageStudents<{ results: CreatedStudent[] }>({
    action: 'create',
    class_id: classId,
    students,
  })
  return res.results
}

export async function resetStudentPassword(
  classId: string,
  studentId: string,
): Promise<{ login: string; password: string }> {
  return invokeManageStudents({ action: 'reset_password', class_id: classId, student_id: studentId })
}

// ---------------------------------------------------------------- học sinh

/** RPC join_class trả về uuid lớp khi thành công, ném lỗi (thông điệp tiếng Việt) khi sai. */
export async function joinClass(code: string): Promise<{ class_id: string }> {
  const classId = check(await supabase.rpc('join_class', { p_code: code })) as string
  return { class_id: classId }
}

export async function listStudentClasses(): Promise<StudentClass[]> {
  const rows = check(
    await supabase
      .from('classes')
      .select('id, name, subject, school_year, teacher:profiles!classes_teacher_id_fkey(full_name)')
      .order('name'),
  ) as unknown as Array<Pick<ClassRow, 'id' | 'name' | 'subject' | 'school_year'> & {
    teacher: { full_name: string } | null
  }>
  return rows.map(({ teacher, ...c }) => ({ ...c, teacher_name: teacher?.full_name ?? null }))
}

// ---------------------------------------------------------------- tiện ích

/** Sắp xếp theo tên (từ cuối) rồi họ — kiểu danh sách lớp ở Việt Nam. */
export function sortVietnameseName(a: string, b: string): number {
  const key = (s: string) => {
    const parts = s.trim().split(/\s+/)
    return `${parts[parts.length - 1]} ${parts.slice(0, -1).join(' ')}`
  }
  return key(a).localeCompare(key(b), 'vi')
}

/** Năm học hiện tại, ví dụ "2026-2027" (năm học bắt đầu tháng 8). */
export function currentSchoolYear(now = new Date()): string {
  const y = now.getFullYear()
  return now.getMonth() >= 7 ? `${y}-${y + 1}` : `${y - 1}-${y}`
}
