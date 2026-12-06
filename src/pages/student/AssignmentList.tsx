import { useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AssignmentTypeBadge, OverdueBadge, SubmissionStatusBadge } from '../../components/assignments/Badges'
import { PageHeader } from '../../components/PageHeader'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useAuth } from '../../hooks/useAuth'
import { listMyAssignments } from '../../lib/api/assignments'
import { assignmentWindow, formatScore, summarizeSubmissions } from '../../lib/assignments'
import { cn } from '../../lib/cn'
import { dayjs, formatDateTime } from '../../lib/date'

type Tab = 'todo' | 'done' | 'all'

export default function AssignmentList() {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const loader = useCallback(() => listMyAssignments(userId), [userId])
  const { data, error, loading, reload } = useAsyncData(loader)
  const [tab, setTab] = useState<Tab>('todo')

  const items = useMemo(
    () =>
      (data ?? []).map((a) => {
        const sum = summarizeSubmissions(a.submissions)
        const win = assignmentWindow(a)
        const finished = sum.status !== 'not_started' && sum.status !== 'in_progress'
        const overdue = !finished && (win === 'closed' || win === 'late_open')
        const canStillDo = !finished && win !== 'closed'
        return { a, sum, win, finished, overdue, canStillDo }
      }),
    [data],
  )

  const todo = items.filter((i) => i.canStillDo)
  const done = items.filter((i) => i.finished)
  const shown = tab === 'todo' ? todo : tab === 'done' ? [...done].reverse() : items

  return (
    <>
      <PageHeader title="Bài tập" />

      <div role="group" aria-label="Lọc bài tập" className="mb-4 inline-flex w-full rounded-full bg-secondary p-1 sm:w-auto">
        {(
          [
            ['todo', `Cần làm${data ? ` (${todo.length})` : ''}`],
            ['done', `Đã nộp${data ? ` (${done.length})` : ''}`],
            ['all', 'Tất cả'],
          ] as const
        ).map(([t, label]) => (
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
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-20" />
            ))}
          </div>
        </LoadingBlock>
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : shown.length === 0 ? (
        <EmptyState title={tab === 'todo' ? 'Em không còn bài nào cần làm 🎉' : tab === 'done' ? 'Em chưa nộp bài nào' : 'Chưa có bài tập nào'}>
          {data?.length === 0 && 'Khi giáo viên giao bài, bài tập sẽ hiện ở đây.'}
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {shown.map(({ a, sum, overdue }) => {
            const dueSoon = !overdue && sum.status === 'not_started' && dayjs(a.due_at).diff(dayjs(), 'hour') < 24
            return (
              <li key={a.id}>
                <Link
                  to={`/student/assignments/${a.id}`}
                  className={cn(
                    'block rounded-[2rem] border bg-white p-4 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)] hover:border-coral/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral-dark',
                    overdue ? 'border-status-danger-bg' : 'border-border-warm',
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <AssignmentTypeBadge type={a.type} />
                        <span className="text-xs text-muted-warm">{a.class.name}</span>
                      </div>
                      <p className="mt-1 font-medium [overflow-wrap:anywhere] text-ink">{a.title}</p>
                      <p className={cn('mt-0.5 text-sm', overdue ? 'text-status-danger' : dueSoon ? 'font-medium text-amber-700' : 'text-muted-warm')}>
                        Hạn {formatDateTime(a.due_at)}
                        {dueSoon && ' · sắp hết hạn'}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {overdue ? <OverdueBadge /> : <SubmissionStatusBadge status={sum.status} />}
                      {sum.bestScore !== null && (
                        <span className="text-sm font-semibold text-ink tabular-nums">
                          {formatScore(sum.bestScore)}/{formatScore(a.max_score)}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
