import { useCallback, useId, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { AssignmentTypeBadge, SubmissionStatusBadge } from '../../components/assignments/Badges'
import { QuizReviewView } from '../../components/assignments/QuizReviewView'
import { ConfirmDialog, Modal } from '../../components/Modal'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { Button } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useClassContext } from '../../hooks/useClassContext'
import {
  getAssignment,
  getQuizReview,
  listAssignmentSubmissions,
  softDeleteAssignment,
  type AssignmentView,
  type SubmissionSummary,
} from '../../lib/api/assignments'
import { listClassStudents, type ClassStudent } from '../../lib/api/classes'
import {
  assignmentWindow,
  formatScore,
  SHOW_ANSWERS_LABELS,
  summarizeSubmissions,
  type StudentAssignmentStatus,
} from '../../lib/assignments'
import { cn } from '../../lib/cn'
import { formatDateTime } from '../../lib/date'

type Filter = 'all' | 'done' | 'not_done'

export default function AssignmentResults() {
  const { cls } = useClassContext()
  const { assignmentId = '' } = useParams()
  const loader = useCallback(
    () => Promise.all([getAssignment(assignmentId), listClassStudents(cls.id), listAssignmentSubmissions(assignmentId)]),
    [assignmentId, cls.id],
  )
  const { data, error, loading, reload } = useAsyncData(loader)

  if (loading && !data) {
    return (
      <LoadingBlock label="Đang tải kết quả…">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="mt-4 h-24" />
        <Skeleton className="mt-4 h-64" />
      </LoadingBlock>
    )
  }
  if (error) return <ErrorState message={error} onRetry={reload} />
  const [assignment, students, submissions] = data!
  if (!assignment || assignment.class_id !== cls.id) {
    return (
      <EmptyState
        title="Không tìm thấy bài tập"
        action={
          <Link to={`/teacher/classes/${cls.id}/assignments`} className="text-sm font-medium text-coral-dark hover:underline">
            Về danh sách bài tập
          </Link>
        }
      >
        Bài tập không tồn tại hoặc đã bị xoá.
      </EmptyState>
    )
  }
  return <ResultsView assignment={assignment} students={students} submissions={submissions} />
}

interface Row {
  student: ClassStudent
  subs: SubmissionSummary[]
  status: StudentAssignmentStatus
  bestScore: number | null
  lastSubmittedAt: string | null
}

function ResultsView({
  assignment,
  students,
  submissions,
}: {
  assignment: AssignmentView
  students: ClassStudent[]
  submissions: SubmissionSummary[]
}) {
  const { cls } = useClassContext()
  const navigate = useNavigate()
  const id = useId()
  const [filter, setFilter] = useState<Filter>('all')
  const [deleting, setDeleting] = useState(false)
  const [viewing, setViewing] = useState<Row | null>(null)

  const rows: Row[] = useMemo(
    () =>
      students.map((student) => {
        const subs = submissions.filter((s) => s.student_id === student.id)
        const sum = summarizeSubmissions(subs)
        const lastSubmittedAt =
          subs
            .map((s) => s.submitted_at)
            .filter((x): x is string => !!x)
            .sort()
            .at(-1) ?? null
        return { student, subs, status: sum.status, bestScore: sum.bestScore, lastSubmittedAt }
      }),
    [students, submissions],
  )

  const done = rows.filter((r) => r.status !== 'not_started' && r.status !== 'in_progress')
  const scores = rows.map((r) => r.bestScore).filter((x): x is number => x !== null)
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null
  const filtered = rows.filter((r) =>
    filter === 'all' ? true : filter === 'done' ? done.includes(r) : !done.includes(r),
  )
  const win = assignmentWindow(assignment)

  return (
    <>
      <Link to={`/teacher/classes/${cls.id}/assignments`} className="text-sm text-muted-warm hover:text-ink hover:underline">
        ← Danh sách bài tập
      </Link>

      <div className="mt-2 mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <AssignmentTypeBadge type={assignment.type} />
            {win === 'upcoming' &&<span className="text-xs text-muted-warm">Chưa mở</span>}
          </div>
          <h2 className="mt-1 text-lg font-bold [overflow-wrap:anywhere] text-ink sm:text-xl">{assignment.title}</h2>
          <p className="text-sm text-muted-warm">
            Mở {formatDateTime(assignment.open_at)} · Hạn {formatDateTime(assignment.due_at)}
            {assignment.allow_late && ' · nhận nộp muộn'}
          </p>
          {assignment.type === 'quiz' && (
            <p className="text-sm text-muted-warm">
              {assignment.time_limit_minutes ? `${assignment.time_limit_minutes} phút` : 'Không giới hạn thời gian'} ·{' '}
              {assignment.max_attempts} lần làm · Đáp án: {SHOW_ANSWERS_LABELS[assignment.show_answers].toLowerCase()}
            </p>
          )}
        </div>
        <div className="flex shrink-0 gap-2">
          <Link
            to={`/teacher/classes/${cls.id}/assignments/${assignment.id}/edit`}
            className="inline-flex min-h-11 items-center rounded-full border border-border-warm bg-white px-4 text-sm font-medium text-ink hover:bg-kem"
          >
            Sửa
          </Link>
          <Button variant="ghost" className="text-status-danger hover:bg-status-danger-bg/30" onClick={() => setDeleting(true)}>
            Xoá
          </Button>
        </div>
      </div>

      {assignment.description && (
        <p className="mb-4 rounded-2xl bg-secondary px-4 py-3 text-sm whitespace-pre-wrap text-ink/80">{assignment.description}</p>
      )}

      <dl className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Đã nộp" value={`${done.length}/${students.length}`} />
        <Stat label="Điểm trung bình" value={`${formatScore(avg)}/${formatScore(assignment.max_score)}`} />
        <Stat label="Cao nhất" value={formatScore(scores.length ? Math.max(...scores) : null)} />
        <Stat label="Thấp nhất" value={formatScore(scores.length ? Math.min(...scores) : null)} />
      </dl>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 id={`${id}-list`} className="font-semibold text-ink">
          Học sinh
        </h3>
        <div role="group" aria-label="Lọc" className="inline-flex rounded-full bg-secondary p-1">
          {(
            [
              ['all', `Tất cả (${rows.length})`],
              ['done', `Đã nộp (${done.length})`],
              ['not_done', `Chưa nộp (${rows.length - done.length})`],
            ] as const
          ).map(([f, label]) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={cn(
                'min-h-9 rounded-full px-3 text-sm font-medium',
                filter === f ? 'bg-white text-ink shadow-sm' : 'text-muted-warm hover:text-ink',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {students.length === 0 ? (
        <EmptyState title="Lớp chưa có học sinh" />
      ) : filtered.length === 0 ? (
        <EmptyState title={filter === 'done' ? 'Chưa có học sinh nào nộp bài' : 'Tất cả học sinh đã nộp bài'} />
      ) : (
        <ul aria-labelledby={`${id}-list`} className="divide-y divide-border-soft overflow-hidden rounded-[2rem] border border-border-warm bg-white shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
          {filtered.map((r) => {
            const canView = assignment.type === 'quiz' && r.subs.some((s) => s.status !== 'in_progress')
            return (
              <li key={r.student.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium [overflow-wrap:anywhere] text-ink">{r.student.full_name}</p>
                  <p className="text-sm text-muted-warm">
                    {r.lastSubmittedAt ? `Nộp ${formatDateTime(r.lastSubmittedAt)}` : r.status === 'in_progress' ? 'Đang làm bài' : 'Chưa nộp'}
                    {r.subs.length > 1 && ` · ${r.subs.length} lượt`}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <SubmissionStatusBadge status={r.status} />
                  <span className="w-16 text-right font-semibold text-ink tabular-nums">
                    {r.bestScore !== null ? formatScore(r.bestScore) : '—'}
                  </span>
                  {canView ? (
                    <Button variant="secondary" className="min-h-9 px-3" onClick={() => setViewing(r)} aria-label={`Xem bài của ${r.student.full_name}`}>
                      Xem bài
                    </Button>
                  ) : (
                    <span className="w-[5.25rem]" aria-hidden="true" />
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <SubmissionViewer row={viewing} onClose={() => setViewing(null)} />

      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        title={`Xoá bài "${assignment.title}"?`}
        confirmLabel="Xoá bài tập"
        danger
        onConfirm={async () => {
          await softDeleteAssignment(assignment.id)
          navigate(`/teacher/classes/${cls.id}/assignments`, { replace: true })
        }}
      >
        <p>Bài tập sẽ bị ẩn với học sinh và phụ huynh.</p>
        {submissions.length > 0 && <p>{submissions.length} lượt làm bài và điểm vẫn được lưu giữ, không bị xoá.</p>}
      </ConfirmDialog>
    </>
  )
}

function SubmissionViewer({ row, onClose }: { row: Row | null; onClose: () => void }) {
  const attempts = (row?.subs ?? []).filter((s) => s.status !== 'in_progress').sort((a, b) => b.attempt_no - a.attempt_no)
  const [selected, setSelected] = useState<string | null>(null)
  const submissionId = selected && attempts.some((a) => a.id === selected) ? selected : (attempts[0]?.id ?? null)

  return (
    <Modal
      open={!!row}
      onClose={() => {
        setSelected(null)
        onClose()
      }}
      title={row ? `Bài làm của ${row.student.full_name}` : ''}
      size="lg"
    >
      {row && (
        <>
          {attempts.length > 1 && (
            <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Chọn lượt làm">
              {attempts.map((a) => (
                <Button
                  key={a.id}
                  variant={a.id === submissionId ? 'primary' : 'secondary'}
                  className="min-h-9 px-3"
                  aria-pressed={a.id === submissionId}
                  onClick={() => setSelected(a.id)}
                >
                  Lượt {a.attempt_no}: {formatScore(a.score)}
                </Button>
              ))}
            </div>
          )}
          {submissionId ? (
            <ReviewLoader key={submissionId} submissionId={submissionId} />
          ) : (
            <p className="text-sm text-muted-warm">Chưa có bài nộp.</p>
          )}
        </>
      )}
    </Modal>
  )
}

function ReviewLoader({ submissionId }: { submissionId: string }) {
  const loader = useCallback(() => getQuizReview(submissionId), [submissionId])
  const { data, error, loading, reload } = useAsyncData(loader)
  if (loading && !data) return <Skeleton className="h-64" />
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!data) return null
  return <QuizReviewView review={data} headingLevel={3} selectedLabel="HS chọn" />
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[2rem] border border-border-warm bg-white p-3">
      <dt className="text-xs text-muted-warm">{label}</dt>
      <dd className="mt-1 text-lg font-bold text-ink tabular-nums sm:text-xl">{value}</dd>
    </div>
  )
}
