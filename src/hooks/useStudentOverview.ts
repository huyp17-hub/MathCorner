import { useCallback } from 'react'
import { useAuth } from './useAuth'
import { useAsyncData } from './useAsyncData'
import { listMyAssignments, type StudentAssignmentRow } from '../lib/api/assignments'
import { listMyAttendance, type MyAttendanceRecord } from '../lib/api/attendance'
import { dayjs, VN_TZ } from '../lib/date'
import type { AttendanceStatus } from '../lib/types'

export interface StudentOverview {
  assignments: StudentAssignmentRow[]
  attendance: MyAttendanceRecord[]
  stats: {
    pending: number
    submitted: number
    sessionsThisMonth: number
    presentThisMonth: number
    attendanceRate: number
    streak: number
    avgScore: number | null
    nearestDue: string | null
  }
  weekDays: WeekDay[]
}

export interface WeekDay {
  date: string
  label: string
  isToday: boolean
  attendance: AttendanceStatus | null
  hasClass: boolean
}

function computeWeek(attendance: MyAttendanceRecord[]): WeekDay[] {
  const now = dayjs().tz(VN_TZ)
  const monday = now.startOf('week').add(1, 'day')
  const dayLabels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

  const attendanceByDate = new Map<string, AttendanceStatus>()
  const classDates = new Set<string>()
  for (const r of attendance) {
    attendanceByDate.set(r.session.date, r.status)
    classDates.add(r.session.date)
  }

  return dayLabels.map((label, i) => {
    const d = monday.add(i, 'day')
    const dateStr = d.format('YYYY-MM-DD')
    return {
      date: dateStr,
      label,
      isToday: d.isSame(now, 'day'),
      attendance: attendanceByDate.get(dateStr) ?? null,
      hasClass: classDates.has(dateStr),
    }
  })
}

function computeStreak(attendance: MyAttendanceRecord[]): number {
  const sorted = [...attendance]
    .filter((r) => r.status === 'present' || r.status === 'late')
    .sort((a, b) => b.session.date.localeCompare(a.session.date))
  let streak = 0
  for (const r of sorted) {
    if (r.status === 'present' || r.status === 'late') streak++
    else break
  }
  return streak
}

function computeStats(assignments: StudentAssignmentRow[], attendance: MyAttendanceRecord[]) {
  const now = dayjs().tz(VN_TZ)
  const thisMonth = now.format('YYYY-MM')

  const pending = assignments.filter((a) => {
    const sub = a.submissions[0]
    return !sub || sub.status === 'in_progress'
  })
  const submitted = assignments.filter((a) => {
    const sub = a.submissions[0]
    return sub && (sub.status === 'submitted' || sub.status === 'graded')
  })

  const monthAttendance = attendance.filter((r) => r.session.date.startsWith(thisMonth))
  const sessionsThisMonth = monthAttendance.length
  const presentThisMonth = monthAttendance.filter(
    (r) => r.status === 'present' || r.status === 'late',
  ).length
  const attendanceRate = sessionsThisMonth > 0 ? Math.round((presentThisMonth / sessionsThisMonth) * 100) : 0

  const graded = assignments.flatMap((a) =>
    a.submissions.filter((s) => s.status === 'graded' && s.score != null && s.max_score),
  )
  const avgScore =
    graded.length > 0
      ? Math.round(
          (graded.reduce((sum, s) => sum + ((s.score ?? 0) / (s.max_score ?? 1)) * 10, 0) / graded.length) * 10,
        ) / 10
      : null

  const nearestDue = pending
    .filter((a) => dayjs(a.due_at).isAfter(now))
    .sort((a, b) => a.due_at.localeCompare(b.due_at))[0]?.due_at ?? null

  return {
    pending: pending.length,
    submitted: submitted.length,
    sessionsThisMonth,
    presentThisMonth,
    attendanceRate,
    streak: computeStreak(attendance),
    avgScore,
    nearestDue,
  }
}

export function useStudentOverview() {
  const { user } = useAuth()
  const studentId = user?.id ?? ''

  const loader = useCallback(async (): Promise<StudentOverview> => {
    const [assignments, attendance] = await Promise.all([
      listMyAssignments(studentId),
      listMyAttendance(studentId),
    ])

    return {
      assignments,
      attendance,
      stats: computeStats(assignments, attendance),
      weekDays: computeWeek(attendance),
    }
  }, [studentId])

  return useAsyncData(loader)
}
