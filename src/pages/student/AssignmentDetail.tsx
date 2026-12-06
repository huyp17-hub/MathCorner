import { ExternalLink, FileText } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { AssignmentTypeBadge, SubmissionStatusBadge } from '../../components/assignments/Badges'
import { ConfirmDialog } from '../../components/Modal'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { Alert, Button } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useAuth } from '../../hooks/useAuth'
import { getAssignmentFileSignedUrl, getMyAssignment, listAssignmentFiles, startQuiz, type StudentAssignmentRow } from '../../lib/api/assignments'
import { assignmentWindow, formatScore, quizDeadline, SHOW_ANSWERS_LABELS, summarizeSubmissions } from '../../lib/assignments'
import { dayjs, formatDateTime } from '../../lib/date'
import { toFriendlyError } from '../../lib/errors'
import type { AssignmentFile } from '../../lib/types'

export default function AssignmentDetail() {
  const { assignmentId = '' } = useParams()
  const { user } = useAuth()
  const userId = user?.id ?? ''
  // Lượt bỏ dở đã hết giờ sẽ được server tự chốt khi start_attempt/get_quiz được gọi lại.
  const loader = useCallback(() => getMyAssignment(assignmentId, userId), [assignmentId, userId])
  const { data, error, loading, reload } = useAsyncData(loader)

  if (loading && data === undefined) {
    return (
      <LoadingBlock label="Đang tải bài tập…">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="mt-4 h-40" />
      </LoadingBlock>
    )
  }
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!data) {
    return (
      <EmptyState
        title="Không tìm thấy bài tập"
        action={
          <Link to="/student/assignments" className="text-sm font-medium text-coral-dark hover:underline">
            Về danh sách bài tập
          </Link>
        }
      >
        Bài tập không tồn tại, chưa mở hoặc đã bị xoá.
      </EmptyState>
    )
  }
  return <DetailView a={data} />
}

function DetailView({ a }: { a: StudentAssignmentRow }) {
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  const [attachedFiles, setAttachedFiles] = useState<AssignmentFile[]>([])

  useEffect(() => {
    listAssignmentFiles(a.id).then(setAttachedFiles).catch(() => {})
  }, [a.id])

  const sum = summarizeSubmissions(a.submissions)
  const win = assignmentWindow(a)
  const attemptsLeft = a.max_attempts - sum.attempts
  const finished = a.submissions.filter((s) => s.status !== 'in_progress').sort((x, y) => y.attempt_no - x.attempt_no)
  const deadline = sum.inProgress ? quizDeadline(a, sum.inProgress.started_at) : null

  const go = async () => {
    setStarting(true)
    setStartError(null)
    try {
      const { submission_id } = await startQuiz(a.id)
      navigate(`/student/assignments/${a.id}/quiz/${submission_id}`)
    } catch (e) {
      console.error(e)
      setStartError(toFriendlyError(e))
      setStarting(false)
      setConfirming(false)
    }
  }

  let action: React.ReactNode = null
  if (a.type === 'quiz') {
    if (sum.inProgress) {
      action = (
        <Button onClick={go} loading={starting} className="w-full sm:w-auto">
          Tiếp tục làm bài
        </Button>
      )
    } else if (win === 'closed') {
      action = <p className="text-sm text-muted-warm">Bài đã hết hạn nộp.</p>
    } else if (attemptsLeft <= 0) {
      action = <p className="text-sm text-muted-warm">Em đã dùng hết {a.max_attempts} lần làm bài.</p>
    } else {
      action = (
        <Button onClick={() => setConfirming(true)} className="w-full sm:w-auto">
          {sum.attempts === 0 ? 'Bắt đầu làm bài' : `Làm lại (còn ${attemptsLeft} lần)`}
        </Button>
      )
    }
  }

  return (
    <>
      <Link to="/student/assignments" className="text-sm text-muted-warm hover:text-ink hover:underline">
        ← Bài tập
      </Link>

      <div className="mt-2 rounded-[2rem] border border-border-warm bg-white p-4 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)] sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <AssignmentTypeBadge type={a.type} />
          <span className="text-sm text-muted-warm">{a.class.name}</span>
          <SubmissionStatusBadge status={sum.status} className="ml-auto" />
        </div>
        <h1 className="mt-2 text-xl font-bold [overflow-wrap:anywhere] text-ink sm:text-2xl">{a.title}</h1>

        <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <Info label="Hạn nộp" value={formatDateTime(a.due_at) + (a.allow_late ? ' (nhận nộp muộn)' : '')} />
          {a.type === 'quiz' && (
            <>
              <Info label="Thời gian làm" value={a.time_limit_minutes ? `${a.time_limit_minutes} phút` : 'Không giới hạn'} />
              <Info label="Số lần làm" value={`${sum.attempts}/${a.max_attempts} lần đã dùng`} />
              <Info label="Xem đáp án" value={SHOW_ANSWERS_LABELS[a.show_answers]} />
            </>
          )}
          <Info label="Điểm tối đa" value={formatScore(a.max_score)} />
          {sum.bestScore !== null && <Info label="Điểm của em" value={formatScore(sum.bestScore)} strong />}
        </dl>

        {a.description && <p className="mt-4 text-sm whitespace-pre-wrap text-ink/80">{a.description}</p>}

        {attachedFiles.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-sm font-medium text-ink/80">File đính kèm</p>
            <ul className="space-y-1.5">
              {attachedFiles.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={async () => {
                      const url = await getAssignmentFileSignedUrl(f.storage_path)
                      window.open(url, '_blank')
                    }}
                    className="flex w-full items-center gap-3 rounded-xl border border-border-warm bg-kem px-3.5 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <FileText className="size-5 shrink-0 text-muted-warm" strokeWidth={1.75} />
                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{f.file_name}</span>
                      <span className="text-xs text-muted-warm">
                        {f.size < 1048576 ? `${(f.size / 1024).toFixed(0)} KB` : `${(f.size / 1048576).toFixed(1)} MB`}
                      </span>
                    </div>
                    <ExternalLink className="size-4 shrink-0 text-coral-dark" strokeWidth={1.75} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {sum.inProgress && deadline && (
          <div className="mt-4">
            <Alert kind="info">
              Em đang làm dở bài này. Thời gian vẫn tính: hết giờ lúc {formatDateTime(deadline.toISOString())}.
            </Alert>
          </div>
        )}
        {startError && (
          <div className="mt-4">
            <Alert>{startError}</Alert>
          </div>
        )}

        {a.type === 'essay' ? (
          <div className="mt-4">
            <Alert kind="info">
              Chức năng nộp bài tự luận trực tiếp đang được hoàn thiện. Hiện tại, hãy nộp bài qua Zalo hoặc email cho giáo viên.
            </Alert>
          </div>
        ) : (
          action && <div className="mt-5">{action}</div>
        )}
      </div>

      {finished.length > 0 && (
        <section aria-labelledby="attempts-title" className="mt-6">
          <h2 id="attempts-title" className="mb-2 text-lg font-bold text-ink">
            Các lần đã làm
          </h2>
          <ul className="divide-y divide-border-soft overflow-hidden rounded-[2rem] border border-border-warm bg-white shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
            {finished.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink">Lần {s.attempt_no}</p>
                  <p className="text-sm text-muted-warm">{s.submitted_at && `Nộp ${formatDateTime(s.submitted_at)}`}</p>
                </div>
                <SubmissionStatusBadge status={s.status} />
                <span className="w-16 text-right font-semibold tabular-nums">
                  {formatScore(s.score)}/{formatScore(a.max_score)}
                </span>
                {a.type === 'quiz' && (
                  <Link
                    to={`/student/assignments/${a.id}/review/${s.id}`}
                    className="inline-flex min-h-9 items-center rounded-full px-2 text-sm font-medium text-coral-dark hover:bg-coral-mist"
                    aria-label={`Xem lại lần ${s.attempt_no}`}
                  >
                    Xem lại
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Bắt đầu làm bài?"
        confirmLabel="Bắt đầu"
        onConfirm={go}
      >
        {a.time_limit_minutes ? (
          <p>
            Em có <strong>{a.time_limit_minutes} phút</strong> kể từ khi bấm Bắt đầu
            {!a.allow_late && dayjs(a.due_at).diff(dayjs(), 'minute') < a.time_limit_minutes && (
              <> (nhưng bài sẽ đóng lúc {formatDateTime(a.due_at)})</>
            )}
            . Đồng hồ vẫn chạy nếu em thoát ra; hết giờ bài sẽ tự nộp.
          </p>
        ) : (
          <p>Bài không giới hạn thời gian. Câu trả lời được lưu tự động, em có thể quay lại làm tiếp trước khi nộp.</p>
        )}
        <p>Đây là lần làm thứ {sum.attempts + 1}/{a.max_attempts}.</p>
      </ConfirmDialog>
    </>
  )
}

function Info({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3 border-b border-border-soft py-1 sm:block sm:border-0">
      <dt className="text-muted-warm">{label}</dt>
      <dd className={strong ? 'font-semibold text-ink' : 'text-ink'}>{value}</dd>
    </div>
  )
}
