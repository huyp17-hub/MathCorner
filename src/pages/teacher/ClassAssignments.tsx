import { useCallback } from 'react'
import { Link } from 'react-router'
import { AssignmentTypeBadge } from '../../components/assignments/Badges'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useClassContext } from '../../hooks/useClassContext'
import { listClassAssignments } from '../../lib/api/assignments'
import { listClassStudents } from '../../lib/api/classes'
import { assignmentWindow, formatScore, summarizeSubmissions } from '../../lib/assignments'
import { formatDateTime } from '../../lib/date'

const WINDOW_LABELS = {
  upcoming: { text: 'Chưa mở', cls: 'text-muted-warm' },
  open: { text: 'Đang mở', cls: 'text-status-success' },
  late_open: { text: 'Quá hạn · nhận nộp muộn', cls: 'text-amber-700' },
  closed: { text: 'Đã đóng', cls: 'text-muted-warm' },
} as const

export default function ClassAssignments() {
  const { cls } = useClassContext()
  const loader = useCallback(
    () => Promise.all([listClassAssignments(cls.id), listClassStudents(cls.id)]),
    [cls.id],
  )
  const { data, error, loading, reload } = useAsyncData(loader)
  const newLink = `/teacher/classes/${cls.id}/assignments/new`

  return (
    <section aria-labelledby="assignments-title">
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="assignments-title" className="text-lg font-bold text-ink">
          Bài tập {data && <span className="font-normal text-muted-warm">({data[0].length})</span>}
        </h2>
        <Link
          to={newLink}
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-coral px-4 text-sm font-medium text-ink hover:bg-coral-dark"
        >
          + Tạo bài tập
        </Link>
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
      ) : data && data[0].length === 0 ? (
        <EmptyState
          title="Lớp chưa có bài tập nào"
          action={
            <Link to={newLink} className="text-sm font-medium text-coral-dark hover:underline">
              Tạo bài tập đầu tiên
            </Link>
          }
        >
          Bài trắc nghiệm được chấm tự động ngay khi học sinh nộp.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-border-soft overflow-hidden rounded-[2rem] border border-border-warm bg-white shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
          {data?.[0].map((a) => {
            const studentIds = new Set(data[1].map((s) => s.id))
            const byStudent = new Map<string, typeof a.submissions>()
            for (const s of a.submissions) {
              if (!studentIds.has(s.student_id)) continue
              byStudent.set(s.student_id, [...(byStudent.get(s.student_id) ?? []), s])
            }
            const summaries = [...byStudent.values()].map((subs) => summarizeSubmissions(subs))
            const submitted = summaries.filter((s) => s.status !== 'not_started' && s.status !== 'in_progress').length
            const scores = summaries.map((s) => s.bestScore).filter((x): x is number => x !== null)
            const avg = scores.length ? scores.reduce((x, y) => x + y, 0) / scores.length : null
            const pending = a.type === 'essay' ? summaries.filter((s) => s.status === 'submitted').length : 0
            const w = WINDOW_LABELS[assignmentWindow(a)]
            return (
              <li key={a.id}>
                <Link
                  to={`/teacher/classes/${cls.id}/assignments/${a.id}`}
                  className="flex flex-col gap-2 px-4 py-3 hover:bg-kem focus-visible:bg-kem focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-coral-dark sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <AssignmentTypeBadge type={a.type} />
                      <p className="font-medium [overflow-wrap:anywhere] text-ink">{a.title}</p>
                    </div>
                    <p className="mt-0.5 text-sm text-muted-warm">
                      Hạn {formatDateTime(a.due_at)} · <span className={w.cls}>{w.text}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-4 text-sm text-muted-warm sm:text-right">
                    <span>
                      <strong className="text-ink tabular-nums">
                        {submitted}/{data[1].length}
                      </strong>{' '}
                      đã nộp
                    </span>
                    {pending > 0 && <span className="font-medium text-amber-700">{pending} chờ chấm</span>}
                    <span>
                      TB <strong className="text-ink tabular-nums">{formatScore(avg)}</strong>/{formatScore(a.max_score)}
                    </span>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
