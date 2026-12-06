import { supabase } from '../supabase'
import type { Attendance, AttendanceStatus, Session } from '../types'

export interface SessionInput {
  /** yyyy-MM-dd */
  date: string
  period: string | null
  note: string | null
}

export interface SessionWithStatuses extends Session {
  statuses: AttendanceStatus[]
}

export type AttendanceEntry = Pick<Attendance, 'student_id' | 'status' | 'note'>

export interface MyAttendanceRecord {
  status: AttendanceStatus
  note: string | null
  session: Pick<Session, 'id' | 'date' | 'period' | 'note'> & {
    class: { id: string; name: string; subject: string | null }
  }
}

const SESSION_COLUMNS = 'id, class_id, date, period, note, created_at'

function check<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw result.error
  return result.data
}

// ---------------------------------------------------------------- giáo viên

/** Buổi học của lớp (mới nhất trước), kèm trạng thái điểm danh để tóm tắt. Lọc theo khoảng ngày nếu có. */
export async function listSessions(
  classId: string,
  range: { from?: string; to?: string } = {},
): Promise<SessionWithStatuses[]> {
  let q = supabase
    .from('class_sessions')
    .select(`${SESSION_COLUMNS}, attendance(student_id, status)`)
    .eq('class_id', classId)
  if (range.from) q = q.gte('date', range.from)
  if (range.to) q = q.lte('date', range.to)
  const rows = check(
    await q.order('date', { ascending: false }).order('created_at', { ascending: false }),
  ) as unknown as Array<Session & { attendance: Array<{ student_id: string; status: AttendanceStatus }> }>
  return rows.map(({ attendance, ...s }) => ({ ...s, statuses: attendance.map((a) => a.status) }))
}

/** Dữ liệu thô cho thống kê: mọi dòng điểm danh trong khoảng ngày */
export async function listAttendanceInRange(
  classId: string,
  range: { from?: string; to?: string },
): Promise<{ sessionCount: number; records: Array<{ student_id: string; status: AttendanceStatus }> }> {
  let q = supabase.from('class_sessions').select('id, attendance(student_id, status)').eq('class_id', classId)
  if (range.from) q = q.gte('date', range.from)
  if (range.to) q = q.lte('date', range.to)
  const rows = check(await q) as unknown as Array<{
    id: string
    attendance: Array<{ student_id: string; status: AttendanceStatus }>
  }>
  return { sessionCount: rows.length, records: rows.flatMap((r) => r.attendance) }
}

export async function getSession(sessionId: string): Promise<Session | null> {
  return check(
    await supabase.from('class_sessions').select(SESSION_COLUMNS).eq('id', sessionId).maybeSingle(),
  ) as Session | null
}

export async function createSession(classId: string, input: SessionInput): Promise<Session> {
  return check(
    await supabase
      .from('class_sessions')
      .insert({ class_id: classId, ...input })
      .select(SESSION_COLUMNS)
      .single(),
  ) as Session
}

export async function updateSession(sessionId: string, input: SessionInput): Promise<Session> {
  return check(
    await supabase.from('class_sessions').update(input).eq('id', sessionId).select(SESSION_COLUMNS).single(),
  ) as Session
}

export async function deleteSession(sessionId: string): Promise<void> {
  check(await supabase.from('class_sessions').delete().eq('id', sessionId))
}

export async function getSessionAttendance(sessionId: string): Promise<AttendanceEntry[]> {
  return check(
    await supabase.from('attendance').select('student_id, status, note').eq('session_id', sessionId),
  ) as AttendanceEntry[]
}

/** Lưu điểm danh cả lớp một lần (thêm mới hoặc cập nhật) */
export async function saveAttendance(sessionId: string, entries: AttendanceEntry[]): Promise<void> {
  if (entries.length === 0) return
  check(
    await supabase
      .from('attendance')
      .upsert(
        entries.map((e) => ({ session_id: sessionId, ...e })),
        { onConflict: 'session_id,student_id' },
      ),
  )
}

// ---------------------------------------------------------------- học sinh

/** Lịch sử điểm danh của học sinh đang đăng nhập (RLS chỉ trả về dòng của chính mình) */
export async function listMyAttendance(studentId: string): Promise<MyAttendanceRecord[]> {
  const rows = check(
    await supabase
      .from('attendance')
      .select(
        'status, note, session:class_sessions!inner(id, date, period, note, class:classes!inner(id, name, subject))',
      )
      .eq('student_id', studentId),
  ) as unknown as MyAttendanceRecord[]
  return rows.sort((a, b) => b.session.date.localeCompare(a.session.date))
}

export async function listMyClassAttendance(studentId: string, classId: string): Promise<MyAttendanceRecord[]> {
  const rows = check(
    await supabase
      .from('attendance')
      .select(
        'status, note, session:class_sessions!inner(id, date, period, note, class:classes!inner(id, name, subject))',
      )
      .eq('student_id', studentId)
      .eq('session.class_id', classId),
  ) as unknown as MyAttendanceRecord[]
  return rows.sort((a, b) => b.session.date.localeCompare(a.session.date))
}
