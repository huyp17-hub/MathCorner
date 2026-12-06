import { AlertTriangle, BookOpen, Calendar } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import { Link } from 'react-router'
import { AssignmentTypeBadge } from '../../components/assignments/Badges'
import { ChildSelector } from '../../components/ChildSelector'
import { KhoiDauTrang } from '../../components/KhoiDauTrang'
import { EmptyState, ErrorState, Skeleton } from '../../components/StateViews'
import { Button } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useAuth } from '../../hooks/useAuth'
import { useChildContext } from '../../hooks/useChildContext'
import { getChildAssignments, getChildAttendance } from '../../lib/api/parents'
import { cn } from '../../lib/cn'
import { formatDate, formatDateTime } from '../../lib/date'
import { formatScore } from '../../lib/assignments'
import { ATTENDANCE_STATUS_LABELS } from '../../lib/types'

export default function ParentDashboard() {
  const { displayName } = useAuth()
  const { children, selected } = useChildContext()

  if (children.length === 0) {
    return (
      <>
        <KhoiDauTrang handwriting="Chào anh/chị," title={displayName} summary="Theo dõi việc học của con" />
        <div className="mt-8">
          <EmptyState title="Chưa liên kết con">
            <p className="mb-4">Nhập mã phụ huynh do giáo viên cung cấp để xem thông tin học tập của con.</p>
            <Link to="/parent/link">
              <Button>Liên kết con</Button>
            </Link>
          </EmptyState>
        </div>
      </>
    )
  }

  return (
    <>
      <KhoiDauTrang handwriting="Chào anh/chị," title={displayName} summary={`Đang theo dõi ${children.length} con`} />
      <div className="mt-4">
        <ChildSelector />
      </div>
      {selected && <ChildDashboard studentId={selected.student_id} />}
    </>
  )
}

function ChildDashboard({ studentId }: { studentId: string }) {
  const assignLoader = useCallback(() => getChildAssignments(studentId), [studentId])
  const attendLoader = useCallback(() => getChildAttendance(studentId), [studentId])
  const { data: assignments, error: aErr, loading: aLoading } = useAsyncData(assignLoader)
  const { data: attendance, error: attErr, loading: attLoading } = useAsyncData(attendLoader)

  const overdue = useMemo(
    () => (assignments ?? []).filter((a) => a.is_overdue && (!a.status || a.status === 'not_started')),
    [assignments],
  )
  const recentGraded = useMemo(
    () => (assignments ?? []).filter((a) => a.status === 'graded').slice(0, 5),
    [assignments],
  )
  const recentAbsent = useMemo(
    () => (attendance ?? []).filter((r) => r.status === 'absent' || r.status === 'excused').slice(0, 5),
    [attendance],
  )

  return (
    <div className="mt-2 grid gap-5 lg:grid-cols-2">
      {/* Bài quá hạn */}
      <section className="rounded-[2rem] border border-border-warm bg-white p-4 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
        <h2 className="mb-3 flex items-center gap-2 font-bold text-ink">
          <AlertTriangle className="size-5 text-status-danger" strokeWidth={1.75} />
          Bài quá hạn chưa nộp
          {overdue.length > 0 && (
            <span className="rounded-full bg-status-danger-bg px-2 py-0.5 text-xs font-medium text-status-danger">
              {overdue.length}
            </span>
          )}
        </h2>
        {aLoading ? (
          <Skeleton className="h-16" />
        ) : aErr ? (
          <ErrorState message={aErr} />
        ) : overdue.length === 0 ? (
          <p className="text-sm text-muted-warm">Không có bài quá hạn.</p>
        ) : (
          <ul className="space-y-2">
            {overdue.map((a) => (
              <li key={a.assignment_id} className="flex items-center gap-3 rounded-xl border border-status-danger-bg bg-status-danger-bg/30 px-3 py-2">
                <AssignmentTypeBadge type={a.type} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{a.title}</p>
                  <p className="text-xs text-status-danger">Hạn {formatDateTime(a.due_at)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Link to="/parent/assignments" className="mt-3 block text-sm font-medium text-coral-dark hover:underline">
          Xem tất cả bài tập →
        </Link>
      </section>

      {/* Điểm gần đây */}
      <section className="rounded-[2rem] border border-border-warm bg-white p-4 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
        <h2 className="mb-3 flex items-center gap-2 font-bold text-ink">
          <BookOpen className="size-5 text-coral-dark" strokeWidth={1.75} />
          Điểm gần đây
        </h2>
        {aLoading ? (
          <Skeleton className="h-16" />
        ) : recentGraded.length === 0 ? (
          <p className="text-sm text-muted-warm">Chưa có bài được chấm.</p>
        ) : (
          <ul className="space-y-2">
            {recentGraded.map((a) => (
              <li key={a.assignment_id} className="flex items-center justify-between gap-3 rounded-xl border border-border-warm px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{a.title}</p>
                  <p className="text-xs text-muted-warm">{a.class_name}</p>
                </div>
                <span className="shrink-0 text-sm font-bold tabular-nums text-ink">
                  {formatScore(a.score)}/{formatScore(a.max_score)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Vắng gần đây */}
      <section className="rounded-[2rem] border border-border-warm bg-white p-4 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)] lg:col-span-2">
        <h2 className="mb-3 flex items-center gap-2 font-bold text-ink">
          <Calendar className="size-5 text-status-warning" strokeWidth={1.75} />
          Các buổi vắng gần đây
        </h2>
        {attLoading ? (
          <Skeleton className="h-16" />
        ) : attErr ? (
          <ErrorState message={attErr} />
        ) : recentAbsent.length === 0 ? (
          <p className="text-sm text-muted-warm">Không có buổi vắng nào gần đây.</p>
        ) : (
          <ul className="space-y-2">
            {recentAbsent.map((r, i) => (
              <li key={i} className="flex items-center gap-3 rounded-xl border border-border-warm px-3 py-2">
                <span className="text-sm font-medium text-ink">{formatDate(r.session_date)}</span>
                <span className="text-xs text-muted-warm">{r.class_name}</span>
                <span className={cn(
                  'ml-auto rounded-full px-2.5 py-0.5 text-xs font-medium',
                  r.status === 'absent' ? 'bg-status-danger-bg text-status-danger' : 'bg-secondary text-muted-warm',
                )}>
                  {ATTENDANCE_STATUS_LABELS[r.status]}
                </span>
              </li>
            ))}
          </ul>
        )}
        <Link to="/parent/attendance" className="mt-3 block text-sm font-medium text-coral-dark hover:underline">
          Xem lịch sử điểm danh →
        </Link>
      </section>
    </div>
  )
}
