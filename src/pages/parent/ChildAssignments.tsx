import { useCallback, useMemo, useState } from 'react'
import { AssignmentTypeBadge } from '../../components/assignments/Badges'
import { ChildSelector } from '../../components/ChildSelector'
import { PageHeader } from '../../components/PageHeader'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useChildContext } from '../../hooks/useChildContext'
import { getChildAssignments, type ChildAssignment } from '../../lib/api/parents'
import { cn } from '../../lib/cn'
import { formatDateTime } from '../../lib/date'
import { formatScore } from '../../lib/assignments'

type Tab = 'all' | 'overdue' | 'graded'

function statusBadge(a: ChildAssignment) {
  if (a.is_overdue && (!a.status || a.status === 'not_started'))
    return { label: 'Quá hạn', cls: 'bg-status-danger-bg text-status-danger' }
  if (a.is_late) return { label: 'Nộp muộn', cls: 'bg-status-warning-bg text-status-warning' }
  const s = a.status ?? 'not_started'
  if (s === 'graded') return { label: 'Đã chấm', cls: 'bg-status-success-bg text-status-success' }
  if (s === 'submitted') return { label: 'Đã nộp', cls: 'bg-status-info-bg text-status-info' }
  if (s === 'in_progress') return { label: 'Đang làm', cls: 'bg-status-info-bg text-status-info' }
  return { label: 'Chưa làm', cls: 'bg-secondary text-muted-warm' }
}

export default function ChildAssignments() {
  const { selected } = useChildContext()
  const [tab, setTab] = useState<Tab>('all')
  const loader = useCallback(
    () => (selected ? getChildAssignments(selected.student_id) : Promise.resolve([])),
    [selected],
  )
  const { data, error, loading, reload } = useAsyncData(loader)

  const items = useMemo(() => {
    if (!data) return []
    const sorted = [...data].sort((a, b) => new Date(b.due_at).getTime() - new Date(a.due_at).getTime())
    if (tab === 'overdue') return sorted.filter((a) => a.is_overdue && (!a.status || a.status === 'not_started'))
    if (tab === 'graded') return sorted.filter((a) => a.status === 'graded')
    return sorted
  }, [data, tab])

  const overdueCount = data?.filter((a) => a.is_overdue && (!a.status || a.status === 'not_started')).length ?? 0

  if (!selected) {
    return (
      <>
        <PageHeader title="Bài tập" />
        <EmptyState title="Chưa chọn con">Vui lòng liên kết con trước.</EmptyState>
      </>
    )
  }

  return (
    <>
      <PageHeader title="Bài tập" />
      <ChildSelector />

      <div role="group" aria-label="Lọc bài tập" className="mb-4 inline-flex w-full rounded-full bg-secondary p-1 sm:w-auto">
        {([
          ['all', 'Tất cả'],
          ['overdue', `Quá hạn${overdueCount > 0 ? ` (${overdueCount})` : ''}`],
          ['graded', 'Đã chấm'],
        ] as const).map(([t, label]) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
            className={cn(
              'min-h-10 flex-1 rounded-full px-4 text-sm font-medium sm:flex-none',
              tab === t ? 'bg-white text-ink shadow-sm' : 'text-muted-warm hover:text-ink',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <LoadingBlock label="Đang tải bài tập…">
          <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>
        </LoadingBlock>
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : items.length === 0 ? (
        <EmptyState title={tab === 'overdue' ? 'Không có bài quá hạn' : 'Chưa có bài tập'} />
      ) : (
        <ul className="space-y-2">
          {items.map((a) => {
            const badge = statusBadge(a)
            return (
              <li key={a.assignment_id} className="rounded-[2rem] border border-border-warm bg-white p-4 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <AssignmentTypeBadge type={a.type} />
                      <span className="text-xs text-muted-warm">{a.class_name}</span>
                    </div>
                    <p className="mt-1 font-medium text-ink [overflow-wrap:anywhere]">{a.title}</p>
                    <p className={cn('mt-0.5 text-sm', a.is_overdue ? 'text-status-danger' : 'text-muted-warm')}>
                      Hạn {formatDateTime(a.due_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', badge.cls)}>
                      {badge.label}
                    </span>
                    {a.score !== null && a.max_score !== null && (
                      <span className="text-sm font-semibold tabular-nums text-ink">
                        {formatScore(a.score)}/{formatScore(a.max_score)}
                      </span>
                    )}
                  </div>
                </div>
                {a.teacher_comment && (
                  <div className="mt-3 rounded-xl border border-border-warm bg-kem px-3 py-2 text-sm text-ink/80">
                    <span className="font-medium text-muted-warm">Nhận xét: </span>
                    {a.teacher_comment}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
