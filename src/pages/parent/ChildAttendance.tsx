import { useCallback, useMemo } from 'react'
import { ChildSelector } from '../../components/ChildSelector'
import { PageHeader } from '../../components/PageHeader'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useChildContext } from '../../hooks/useChildContext'
import { getChildAttendance } from '../../lib/api/parents'
import { cn } from '../../lib/cn'
import { formatDate } from '../../lib/date'
import { ATTENDANCE_STATUS_LABELS, type AttendanceStatus } from '../../lib/types'

const STATUS_STYLE: Record<AttendanceStatus, string> = {
  present: 'bg-status-success-bg text-status-success',
  late: 'bg-status-warning-bg text-status-warning',
  absent: 'bg-status-danger-bg text-status-danger',
  excused: 'bg-secondary text-muted-warm',
}

export default function ChildAttendance() {
  const { selected } = useChildContext()
  const loader = useCallback(
    () => (selected ? getChildAttendance(selected.student_id) : Promise.resolve([])),
    [selected],
  )
  const { data, error, loading, reload } = useAsyncData(loader)

  const stats = useMemo(() => {
    if (!data || data.length === 0) return null
    const total = data.length
    const present = data.filter((r) => r.status === 'present').length
    const late = data.filter((r) => r.status === 'late').length
    const absent = data.filter((r) => r.status === 'absent').length
    const excused = data.filter((r) => r.status === 'excused').length
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0
    return { total, present, late, absent, excused, rate }
  }, [data])

  if (!selected) {
    return (
      <>
        <PageHeader title="Điểm danh" />
        <EmptyState title="Chưa chọn con">Vui lòng liên kết con trước.</EmptyState>
      </>
    )
  }

  return (
    <>
      <PageHeader title="Điểm danh" />
      <ChildSelector />

      {loading && !data ? (
        <LoadingBlock label="Đang tải điểm danh…">
          <Skeleton className="h-24" />
          <Skeleton className="mt-4 h-48" />
        </LoadingBlock>
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Chưa có dữ liệu điểm danh" />
      ) : (
        <>
          {stats && (
            <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <StatCard label="Tổng buổi" value={stats.total} />
              <StatCard label="Có mặt" value={stats.present} className="text-status-success" />
              <StatCard label="Đi muộn" value={stats.late} className="text-status-warning" />
              <StatCard label="Vắng" value={stats.absent} className="text-status-danger" />
              <StatCard label="Chuyên cần" value={`${stats.rate}%`} className="text-info" />
            </div>
          )}

          <div className="overflow-hidden rounded-[2rem] border border-border-warm bg-white shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border-warm bg-kem text-left text-xs font-semibold text-muted-warm">
                  <th className="px-4 py-3">Ngày</th>
                  <th className="px-4 py-3">Lớp</th>
                  <th className="px-4 py-3">Tiết</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 hidden sm:table-cell">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {data.map((r, i) => (
                  <tr key={i} className="hover:bg-kem/50">
                    <td className="px-4 py-3 font-medium text-ink">{formatDate(r.session_date)}</td>
                    <td className="px-4 py-3 text-muted-warm">{r.class_name}</td>
                    <td className="px-4 py-3 text-muted-warm">{r.session_period || '—'}</td>
                    <td className="px-4 py-3">
                      <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', STATUS_STYLE[r.status])}>
                        {ATTENDANCE_STATUS_LABELS[r.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-warm hidden sm:table-cell">{r.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  )
}

function StatCard({ label, value, className }: { label: string; value: number | string; className?: string }) {
  return (
    <div className="rounded-2xl border border-border-warm bg-white p-3 text-center">
      <p className={cn('text-2xl font-bold tabular-nums', className ?? 'text-ink')}>{value}</p>
      <p className="mt-0.5 text-xs text-muted-warm">{label}</p>
    </div>
  )
}
