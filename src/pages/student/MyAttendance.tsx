import { useCallback, useId, useMemo, useState } from 'react'
import { AttendanceBadge, RateText } from '../../components/attendance/AttendanceBits'
import { PageHeader } from '../../components/PageHeader'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useAuth } from '../../hooks/useAuth'
import { listMyAttendance } from '../../lib/api/attendance'
import { countAttendance, formatSessionDate } from '../../lib/attendance'

export default function MyAttendance() {
  const { user } = useAuth()
  const id = useId()
  const userId = user?.id ?? ''
  const loader = useCallback(() => listMyAttendance(userId), [userId])
  const { data: records, error, loading, reload } = useAsyncData(loader)
  const [classFilter, setClassFilter] = useState('all')

  const classes = useMemo(() => {
    const map = new Map<string, { id: string; name: string; subject: string | null }>()
    for (const r of records ?? []) map.set(r.session.class.id, r.session.class)
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  }, [records])

  const filtered = useMemo(
    () => (records ?? []).filter((r) => classFilter === 'all' || r.session.class.id === classFilter),
    [records, classFilter],
  )

  return (
    <>
      <PageHeader title="Điểm danh của em" />

      {loading && !records ? (
        <LoadingBlock label="Đang tải lịch sử điểm danh…">
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
          <Skeleton className="mt-6 h-64" />
        </LoadingBlock>
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !records || records.length === 0 ? (
        <EmptyState title="Chưa có buổi điểm danh nào">
          Khi giáo viên điểm danh các buổi học, kết quả của em sẽ hiện ở đây.
        </EmptyState>
      ) : (
        <>
          <section aria-labelledby={`${id}-summary`}>
            <h2 id={`${id}-summary`} className="sr-only">
              Tổng hợp theo lớp
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {classes.map((c) => {
                const counts = countAttendance(
                  records.filter((r) => r.session.class.id === c.id).map((r) => r.status),
                )
                return (
                  <li key={c.id} className="rounded-[2rem] border border-border-warm bg-white p-4 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold [overflow-wrap:anywhere]">{c.name}</p>
                        {c.subject && <p className="text-sm text-muted-warm">{c.subject}</p>}
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-muted-warm">Chuyên cần</p>
                        <p className="text-lg">
                          <RateText rate={counts.rate} />
                        </p>
                      </div>
                    </div>
                    <dl className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
                      <Count label="Có mặt" value={counts.present} />
                      <Count label="Đi muộn" value={counts.late} />
                      <Count label="Có phép" value={counts.excused} />
                      <Count label="Không phép" value={counts.absent} highlight={counts.absent > 0} />
                    </dl>
                  </li>
                )
              })}
            </ul>
          </section>

          <section aria-labelledby={`${id}-history`} className="mt-8">
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h2 id={`${id}-history`} className="text-lg font-bold text-ink">
                Lịch sử
              </h2>
              {classes.length > 1 && (
                <div className="flex items-center gap-2 text-sm">
                  <label htmlFor={`${id}-class`} className="text-muted-warm">
                    Lớp
                  </label>
                  <select
                    id={`${id}-class`}
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className="min-h-10 rounded-2xl border border-border-warm bg-white px-2"
                  >
                    <option value="all">Tất cả</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <ul className="divide-y divide-border-soft overflow-hidden rounded-[2rem] border border-border-warm bg-white shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
              {filtered.map((r) => (
                <li key={r.session.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{formatSessionDate(r.session.date)}</p>
                    <p className="text-sm [overflow-wrap:anywhere] text-muted-warm">
                      {[classes.length > 1 && r.session.class.name, r.session.period, r.session.note]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {r.note && <p className="mt-1 text-sm text-ink/80">Ghi chú: {r.note}</p>}
                  </div>
                  <AttendanceBadge status={r.status} />
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  )
}

function Count({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className="flex flex-col-reverse rounded-2xl bg-kem py-2">
      <dt className="text-muted-warm">{label}</dt>
      <dd className={`text-lg font-semibold tabular-nums ${highlight ? 'text-status-danger' : 'text-ink'}`}>{value}</dd>
    </div>
  )
}
