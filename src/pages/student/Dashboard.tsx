import { useState } from 'react'
import { Link } from 'react-router'
import { Flame } from 'lucide-react'
import { KhoiDauTrang } from '../../components/KhoiDauTrang'
import { OSoLieu } from '../../components/OSoLieu'
import { KhungChaoTet } from '../../components/tet/KhungChaoTet'
import { TabVienThuoc } from '../../components/TabVienThuoc'
import { TheBaiTap } from '../../components/TheBaiTap'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { useAuth } from '../../hooks/useAuth'
import { useStudentOverview, type WeekDay } from '../../hooks/useStudentOverview'
import { cn } from '../../lib/cn'
import { dayjs, VN_TZ, formatDate } from '../../lib/date'
import type { AttendanceStatus, SubmissionStatus } from '../../lib/types'

const MORNING_GREETINGS = [
  { text: 'Chào buổi sáng,', icon: '☀️' },
  { text: 'Ngày mới tốt lành,', icon: '🌅' },
  { text: 'Sáng nay khoẻ không,', icon: '🌻' },
  { text: 'Chào bạn nhỏ,', icon: '📚' },
  { text: 'Hôm nay học gì nào,', icon: '✏️' },
]

const AFTERNOON_GREETINGS = [
  { text: 'Chào buổi chiều,', icon: '🌤️' },
  { text: 'Chiều nay thế nào,', icon: '📖' },
  { text: 'Tiếp tục nào,', icon: '💪' },
  { text: 'Buổi chiều vui vẻ,', icon: '🎒' },
  { text: 'Cố lên nhé,', icon: '⭐' },
]

const EVENING_GREETINGS = [
  { text: 'Chào buổi tối,', icon: '🌙' },
  { text: 'Tối nay chăm chỉ ghê,', icon: '🌟' },
  { text: 'Học xong nghỉ sớm nhé,', icon: '😴' },
  { text: 'Buổi tối yên tĩnh,', icon: '🪐' },
  { text: 'Hôm nay bạn giỏi lắm,', icon: '🏆' },
]

function greetByHour(): { text: string; icon: string } {
  const h = new Date().getHours()
  const pool = h < 12 ? MORNING_GREETINGS : h < 18 ? AFTERNOON_GREETINGS : EVENING_GREETINGS
  const idx = Math.floor(Math.random() * pool.length)
  return pool[idx]
}

const ATTENDANCE_DOT: Record<AttendanceStatus, { color: string; label: string }> = {
  present: { color: 'bg-status-success', label: 'Có mặt' },
  late: { color: 'bg-status-warning', label: 'Đi muộn' },
  absent: { color: 'bg-status-danger/60', label: 'Vắng' },
  excused: { color: 'bg-status-info', label: 'Có phép' },
}

function WeekStrip({ days }: { days: WeekDay[] }) {
  return (
    <section className="rounded-[2rem] bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold text-ink">Tuần này</h2>
        <div className="flex items-center gap-3 text-xs text-muted-warm">
          <span className="flex items-center gap-1"><span className="inline-block size-2 rounded-full bg-status-success" /> Có mặt</span>
          <span className="flex items-center gap-1"><span className="inline-block size-2 rounded-full bg-status-info" /> Có lớp</span>
          <span className="flex items-center gap-1"><span className="inline-block size-2 rounded-full bg-status-danger/60" /> Vắng</span>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-2">
        {days.map((d) => (
          <div
            key={d.date}
            className={cn(
              'flex flex-col items-center rounded-2xl py-2.5 transition-colors',
              d.isToday ? 'tet-noi bg-coral-mist' : 'bg-secondary',
            )}
          >
            <span className={cn('text-xs font-semibold', d.isToday ? 'text-coral-dark' : 'text-muted-warm')}>
              {d.label}
            </span>
            <span className={cn('mt-0.5 text-sm font-bold tabular-nums', d.isToday ? 'text-ink' : 'text-ink/70')}>
              {dayjs(d.date).format('DD')}
            </span>
            <div className="mt-1.5 size-2.5 rounded-full" title={d.attendance ? ATTENDANCE_DOT[d.attendance].label : d.hasClass ? 'Có lớp' : ''}>
              {d.attendance ? (
                <div className={cn('size-full rounded-full', ATTENDANCE_DOT[d.attendance].color)} />
              ) : d.hasClass ? (
                <div className="size-full rounded-full bg-status-info/40" />
              ) : (
                <div className="size-full rounded-full bg-transparent" />
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function AttendanceMonthGrid({ attendance }: { attendance: Array<{ date: string; status: AttendanceStatus }> }) {
  const now = dayjs().tz(VN_TZ)
  const monthLabel = now.format('MMMM YYYY')
  const thisMonth = now.format('YYYY-MM')
  const monthRecords = attendance.filter((r) => r.date.startsWith(thisMonth))

  if (monthRecords.length === 0) return null

  return (
    <section className="rounded-[2rem] bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold text-ink">Điểm danh {monthLabel}</h2>
        <Link to="/student/classes" className="text-xs font-medium text-coral-dark hover:underline">
          Xem hết
        </Link>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {monthRecords.map((r) => {
          const dot = ATTENDANCE_DOT[r.status]
          return (
            <div
              key={r.date}
              title={`${formatDate(r.date)} · ${dot.label}`}
              className={cn('grid size-9 place-items-center rounded-lg text-xs font-semibold tabular-nums text-white', dot.color)}
            >
              {dayjs(r.date).format('DD')}
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default function StudentDashboard() {
  const { displayName } = useAuth()
  const { data, error, loading, reload } = useStudentOverview()
  const [tab, setTab] = useState<'pending' | 'submitted'>('pending')
  const [greeting] = useState(greetByHour)

  if (loading && !data) {
    return (
      <>
        <KhoiDauTrang handwriting={greeting.text} handwritingIcon={greeting.icon} title={displayName} />
        <KhungChaoTet />
        <LoadingBlock label="Đang tải dữ liệu…">
          <div className="mt-8 grid gap-7 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-4">
              <Skeleton className="h-28" />
              <Skeleton className="h-48" />
            </div>
            <div className="space-y-4">
              <Skeleton className="h-32" />
              <Skeleton className="h-48" />
            </div>
          </div>
        </LoadingBlock>
      </>
    )
  }

  if (error) {
    return (
      <>
        <KhoiDauTrang handwriting={greeting.text} handwritingIcon={greeting.icon} title={displayName} />
        <KhungChaoTet />
        <div className="mt-8">
          <ErrorState message={error} onRetry={reload} />
        </div>
      </>
    )
  }

  const stats = data?.stats
  const assignments = data?.assignments ?? []
  const weekDays = data?.weekDays ?? []
  const attendanceRecords = (data?.attendance ?? []).map((r) => ({
    date: r.session.date,
    status: r.status,
  }))

  const pending = assignments.filter((a) => {
    const sub = a.submissions[0]
    return !sub || sub.status === 'in_progress'
  })
  const submitted = assignments.filter((a) => {
    const sub = a.submissions[0]
    return sub && (sub.status === 'submitted' || sub.status === 'graded')
  })

  const nearestDueFormatted = stats?.nearestDue
    ? dayjs(stats.nearestDue).tz(VN_TZ).format('DD/MM')
    : null

  const summaryNode = stats && stats.pending > 0 ? (
    <span>
      Bạn còn <strong>{stats.pending} bài</strong> cần làm
      {nearestDueFormatted && <> · hạn gần nhất <strong>{nearestDueFormatted}</strong></>}
    </span>
  ) : (
    <span>Không có bài nào cần làm</span>
  )

  const streakBadge = stats && stats.streak >= 2 ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-4 py-2 text-sm font-semibold text-ink shadow-sm backdrop-blur">
      <Flame className="size-4 text-coral" />
      <strong>{stats.streak} buổi</strong> liên tiếp
    </span>
  ) : undefined

  return (
    <>
      <KhoiDauTrang
        handwriting={greeting.text}
        handwritingIcon={greeting.icon}
        title={displayName}
        summary={summaryNode}
        badge={streakBadge}
        actions={
          <Link
            to="/student/classes"
            className="inline-flex min-h-11 items-center rounded-full bg-coral px-5 text-sm font-medium text-ink hover:bg-coral/90 active:scale-[0.97] transition-all"
          >
            Vào lớp bằng mã
          </Link>
        }
      />
      <KhungChaoTet />

      <div className="mt-8 grid gap-7 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* ——— Cột chính ——— */}
        <div className="space-y-6">
          <WeekStrip days={weekDays} />

          {/* Bài tập + tabs */}
          <section>
            <div className="mb-4 flex items-center gap-4">
              <h2 className="text-lg font-bold text-ink">Bài tập</h2>
              <TabVienThuoc
                tabs={[
                  { key: 'pending', label: 'Cần làm', count: pending.length },
                  { key: 'submitted', label: 'Đã nộp', count: submitted.length },
                ]}
                active={tab}
                onChange={(k) => setTab(k as 'pending' | 'submitted')}
              />
            </div>

            {tab === 'pending' && (
              <div className="space-y-4">
                {pending.length === 0 ? (
                  <EmptyState title="Hết bài rồi, nghỉ ngơi chút nhé!">
                    Bài mới của cô sẽ hiện ở đây.
                  </EmptyState>
                ) : (
                  pending
                    .sort((a, b) => a.due_at.localeCompare(b.due_at))
                    .map((a) => {
                      const sub = a.submissions[0]
                      const status: SubmissionStatus | 'not_started' = sub ? sub.status : 'not_started'
                      return (
                        <TheBaiTap
                          key={a.id}
                          id={a.id}
                          title={a.title}
                          type={a.type}
                          subject={a.class.subject}
                          dueAt={a.due_at}
                          status={status}
                          highlight={status === 'in_progress'}
                        />
                      )
                    })
                )}
              </div>
            )}

            {tab === 'submitted' && (
              <div className="space-y-4">
                {submitted.length === 0 ? (
                  <EmptyState title="Chưa có bài nào được nộp">
                    Nộp xong, điểm và lời giải sẽ hiện ở đây.
                  </EmptyState>
                ) : (
                  submitted
                    .sort((a, b) => b.due_at.localeCompare(a.due_at))
                    .map((a) => {
                      const sub = a.submissions[0]
                      return (
                        <TheBaiTap
                          key={a.id}
                          id={a.id}
                          title={a.title}
                          type={a.type}
                          subject={a.class.subject}
                          dueAt={a.due_at}
                          status={sub.status}
                          isLate={sub.is_late}
                          score={sub.score}
                          maxScore={sub.max_score ?? a.max_score}
                        />
                      )
                    })
                )}
              </div>
            )}
          </section>
        </div>

        {/* ——— Cột phụ ——— */}
        <div className="space-y-6">
          {/* Stat grid 2×2 */}
          <div className="grid grid-cols-2 gap-3">
            <OSoLieu
              label="Buổi đã học"
              value={stats?.sessionsThisMonth ?? 0}
              sub="tháng này"
              color="peach"
            />
            <OSoLieu
              label="Chuyên cần"
              value={stats?.attendanceRate != null ? `${stats.attendanceRate}%` : '—'}
              sub={stats?.attendanceRate != null ? undefined : 'chưa có buổi nào'}
              color="sage"
            />
            <OSoLieu
              label="Điểm trung bình"
              value={stats?.avgScore ?? '—'}
              sub={stats?.avgScore != null ? 'thang 10' : 'chưa có bài được chấm'}
              color="lavender"
              className="col-span-2"
            />
          </div>

          <AttendanceMonthGrid attendance={attendanceRecords} />
        </div>
      </div>
    </>
  )
}
