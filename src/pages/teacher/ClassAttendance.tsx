import { useCallback, useId, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AttendanceSummary, RateText } from '../../components/attendance/AttendanceBits'
import { SessionFormDialog } from '../../components/attendance/SessionFormDialog'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { Button, Input } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useClassContext } from '../../hooks/useClassContext'
import { createSession, listAttendanceInRange, listSessions, type SessionInput } from '../../lib/api/attendance'
import { listClassStudents } from '../../lib/api/classes'
import {
  countAttendance,
  formatPlainDate,
  formatRate,
  formatSessionDate,
  isConcerning,
  todayVN,
} from '../../lib/attendance'
import { cn } from '../../lib/cn'
import { dayjs, VN_TZ } from '../../lib/date'
import type { AttendanceStatus } from '../../lib/types'

type View = 'sessions' | 'stats'

export default function ClassAttendance() {
  const [params, setParams] = useSearchParams()
  const view: View = params.get('view') === 'stats' ? 'stats' : 'sessions'

  const setView = (v: View) => {
    const next = new URLSearchParams(params)
    if (v === 'stats') next.set('view', 'stats')
    else next.delete('view')
    setParams(next, { replace: true })
  }

  const segClass = (active: boolean) =>
    cn(
      'min-h-10 flex-1 rounded-md px-4 text-sm font-medium sm:flex-none',
      active ? 'bg-white text-ink shadow-sm' : 'text-muted-warm hover:text-ink',
    )

  return (
    <>
      <div role="group" aria-label="Chế độ xem" className="mb-4 inline-flex w-full rounded-full bg-secondary p-1 sm:w-auto">
        <button type="button" aria-pressed={view === 'sessions'} className={segClass(view === 'sessions')} onClick={() => setView('sessions')}>
          Buổi học
        </button>
        <button type="button" aria-pressed={view === 'stats'} className={segClass(view === 'stats')} onClick={() => setView('stats')}>
          Thống kê
        </button>
      </div>
      {view === 'sessions' ? <SessionsView /> : <StatsView />}
    </>
  )
}

// ------------------------------------------------------------------ buổi học

function SessionsView() {
  const { cls } = useClassContext()
  const navigate = useNavigate()
  const loader = useCallback(() => listSessions(cls.id), [cls.id])
  const { data: sessions, error, loading, reload } = useAsyncData(loader)
  const [creating, setCreating] = useState(false)

  const today = todayVN()
  const hasToday = sessions?.some((s) => s.date === today)

  const handleCreate = async (input: SessionInput) => {
    const s = await createSession(cls.id, input)
    setCreating(false)
    navigate(`/teacher/classes/${cls.id}/attendance/${s.id}`)
  }

  return (
    <section aria-labelledby="sessions-title">
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="sessions-title" className="text-lg font-bold text-ink">
          Buổi học {sessions && <span className="font-normal text-muted-warm">({sessions.length})</span>}
        </h2>
        <Button onClick={() => setCreating(true)}>{hasToday === false ? '+ Điểm danh hôm nay' : '+ Tạo buổi học'}</Button>
      </div>

      {loading && !sessions ? (
        <LoadingBlock label="Đang tải buổi học…">
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        </LoadingBlock>
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : sessions && sessions.length === 0 ? (
        <EmptyState title="Chưa có buổi học nào" action={<Button onClick={() => setCreating(true)}>Tạo buổi học đầu tiên</Button>}>
          Mỗi lần lên lớp, tạo một buổi học rồi tick danh sách. Mặc định tất cả học sinh có mặt.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-border-soft overflow-hidden rounded-[2rem] border border-border-warm bg-white shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
          {sessions?.map((s) => {
            const counts = countAttendance(s.statuses)
            return (
              <li key={s.id}>
                <Link
                  to={`/teacher/classes/${cls.id}/attendance/${s.id}`}
                  className="flex flex-col gap-1 px-4 py-3 hover:bg-kem focus-visible:bg-kem focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-coral-dark sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-ink">
                      {formatSessionDate(s.date)}
                      {s.date === today && (
                        <span className="ml-2 rounded-full bg-coral-mist px-2 py-0.5 text-xs font-medium text-coral-dark">Hôm nay</span>
                      )}
                    </p>
                    {(s.period || s.note) && (
                      <p className="text-sm [overflow-wrap:anywhere] text-muted-warm">
                        {[s.period, s.note].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                  <AttendanceSummary counts={counts} className="shrink-0 text-sm" />
                </Link>
              </li>
            )
          })}
        </ul>
      )}

      <SessionFormDialog open={creating} onClose={() => setCreating(false)} onSubmit={handleCreate} />
    </section>
  )
}

// ------------------------------------------------------------------ thống kê

type Preset = 'month' | '30d' | 'all'

function presetRange(p: Preset): { from: string; to: string } {
  const now = dayjs().tz(VN_TZ)
  if (p === 'month') return { from: now.startOf('month').format('YYYY-MM-DD'), to: now.format('YYYY-MM-DD') }
  if (p === '30d') return { from: now.subtract(29, 'day').format('YYYY-MM-DD'), to: now.format('YYYY-MM-DD') }
  return { from: '', to: '' }
}

function StatsView() {
  const { cls } = useClassContext()
  const id = useId()
  const [params, setParams] = useSearchParams()
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const [sortBy, setSortBy] = useState<'name' | 'absences'>('absences')

  const setRange = (r: { from: string; to: string }) => {
    const next = new URLSearchParams(params)
    if (r.from) next.set('from', r.from)
    else next.delete('from')
    if (r.to) next.set('to', r.to)
    else next.delete('to')
    setParams(next, { replace: true })
  }

  const loader = useCallback(
    () =>
      Promise.all([
        listClassStudents(cls.id),
        listAttendanceInRange(cls.id, { from: from || undefined, to: to || undefined }),
      ]),
    [cls.id, from, to],
  )
  const { data, error, loading, reload } = useAsyncData(loader)

  const rows = useMemo(() => {
    if (!data) return []
    const [students, { records }] = data
    const byStudent = new Map<string, AttendanceStatus[]>()
    for (const r of records) {
      const list = byStudent.get(r.student_id) ?? []
      list.push(r.status)
      byStudent.set(r.student_id, list)
    }
    const result = students.map((s) => ({ student: s, counts: countAttendance(byStudent.get(s.id) ?? []) }))
    if (sortBy === 'absences') {
      // giữ thứ tự tên (đã sắp sẵn) khi bằng nhau
      result.sort((a, b) => b.counts.absences - a.counts.absences || b.counts.late - a.counts.late)
    }
    return result
  }, [data, sortBy])

  const classCounts = useMemo(
    () => countAttendance(data ? data[1].records.map((r) => r.status) : []),
    [data],
  )
  const sessionCount = data?.[1].sessionCount ?? 0
  const invalidRange = !!from && !!to && from > to

  const presetActive = (p: Preset) => {
    const r = presetRange(p)
    return r.from === from && r.to === to
  }

  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="sr-only">
        Thống kê chuyên cần
      </h2>

      <div className="mb-4 rounded-[2rem] border border-border-warm bg-white p-4 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Khoảng thời gian nhanh">
          {(
            [
              ['month', 'Tháng này'],
              ['30d', '30 ngày qua'],
              ['all', 'Tất cả'],
            ] as const
          ).map(([p, label]) => (
            <Button
              key={p}
              variant={presetActive(p) ? 'primary' : 'secondary'}
              className="min-h-9"
              aria-pressed={presetActive(p)}
              onClick={() => setRange(presetRange(p))}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:flex sm:items-end">
          <div>
            <label htmlFor={`${id}-from`} className="block text-sm font-medium text-ink/80">
              Từ ngày
            </label>
            <Input
              id={`${id}-from`}
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => setRange({ from: e.target.value, to })}
              className="mt-1"
            />
          </div>
          <div>
            <label htmlFor={`${id}-to`} className="block text-sm font-medium text-ink/80">
              Đến ngày
            </label>
            <Input
              id={`${id}-to`}
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => setRange({ from, to: e.target.value })}
              className="mt-1"
            />
          </div>
        </div>
        {invalidRange && (
          <p role="alert" className="mt-2 text-sm text-status-danger">
            "Từ ngày" phải trước "Đến ngày".
          </p>
        )}
      </div>

      {loading && !data ? (
        <LoadingBlock label="Đang tính thống kê…">
          <Skeleton className="h-20" />
          <Skeleton className="mt-3 h-64" />
        </LoadingBlock>
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : data && data[0].length === 0 ? (
        <EmptyState title="Lớp chưa có học sinh">Thêm học sinh ở tab "Học sinh" để bắt đầu điểm danh.</EmptyState>
      ) : (
        <div aria-busy={loading}>
          <dl className="mb-4 grid grid-cols-3 gap-3">
            <Stat label="Số buổi" value={String(sessionCount)} />
            <Stat label="Chuyên cần cả lớp" value={formatRate(classCounts.rate)} />
            <Stat label="Lượt vắng" value={String(classCounts.absences)} />
          </dl>
          <p className="mb-2 text-sm text-muted-warm">
            {from || to
              ? `Từ ${from ? formatPlainDate(from) : 'đầu'} đến ${to ? formatPlainDate(to) : 'nay'}`
              : 'Toàn bộ thời gian'}
            . Chuyên cần = (có mặt + đi muộn) / số buổi đã điểm danh.
          </p>

          {sessionCount === 0 ? (
            <EmptyState title="Không có buổi học nào trong khoảng này">Chọn khoảng thời gian khác.</EmptyState>
          ) : (
            <>
              <div className="mb-2 flex items-center justify-end gap-2 text-sm">
                <label htmlFor={`${id}-sort`} className="text-muted-warm">
                  Sắp xếp
                </label>
                <select
                  id={`${id}-sort`}
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'name' | 'absences')}
                  className="min-h-9 rounded-2xl border border-border-warm bg-white px-2 text-sm"
                >
                  <option value="absences">Vắng nhiều nhất</option>
                  <option value="name">Theo tên</option>
                </select>
              </div>

              {/* Điện thoại: thẻ */}
              <ul className="space-y-2 sm:hidden">
                {rows.map(({ student, counts }) => (
                  <li key={student.id} className="rounded-[2rem] border border-border-warm bg-white p-3">
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 font-medium [overflow-wrap:anywhere]">
                        {student.full_name}
                        {isConcerning(counts) && <ConcernBadge />}
                      </p>
                      <RateText rate={counts.rate} />
                    </div>
                    <p className="mt-1 text-xs text-muted-warm">
                      {counts.present} có mặt · {counts.late} muộn · {counts.excused} có phép · {counts.absent} không phép
                    </p>
                  </li>
                ))}
              </ul>

              {/* Màn hình rộng: bảng */}
              <div className="hidden overflow-hidden rounded-[2rem] border border-border-warm bg-white shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)] sm:block">
                <table className="w-full text-left text-sm">
                  <thead className="bg-kem text-xs text-muted-warm uppercase">
                    <tr>
                      <th scope="col" className="px-4 py-2 font-medium">Học sinh</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Có mặt</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Đi muộn</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Có phép</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Không phép</th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">Chuyên cần</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-soft">
                    {rows.map(({ student, counts }) => (
                      <tr key={student.id} className={cn(isConcerning(counts) && 'bg-status-danger-bg/50')}>
                        <th scope="row" className="px-4 py-2 font-medium [overflow-wrap:anywhere]">
                          {student.full_name}
                          {student.student_code && <span className="font-normal text-muted-warm"> · {student.student_code}</span>}
                          {isConcerning(counts) && <ConcernBadge />}
                        </th>
                        <td className="px-3 py-2 text-right tabular-nums">{counts.present}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{counts.late}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{counts.excused}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{counts.absent}</td>
                        <td className="px-4 py-2 text-right">
                          <RateText rate={counts.rate} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[2rem] border border-border-warm bg-white p-3">
      <dt className="text-xs text-muted-warm">{label}</dt>
      <dd className="mt-1 text-lg font-bold tabular-nums text-ink sm:text-xl">{value}</dd>
    </div>
  )
}

function ConcernBadge() {
  return (
    <span className="ml-2 inline-block rounded-full bg-status-danger-bg px-2 py-0.5 align-middle text-xs font-medium text-status-danger">
      Vắng nhiều
    </span>
  )
}
