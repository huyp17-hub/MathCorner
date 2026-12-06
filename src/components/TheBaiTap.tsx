import { Link } from 'react-router'
import { cn } from '../lib/cn'
import { dayjs, VN_TZ, formatDateTime } from '../lib/date'
import type { AssignmentType, SubmissionStatus } from '../lib/types'
import { BookOpen, FileText } from 'lucide-react'

interface TheBaiTapProps {
  id: string
  title: string
  type: AssignmentType
  subject?: string | null
  dueAt: string
  status: SubmissionStatus | 'not_started'
  isLate?: boolean
  score?: number | null
  maxScore?: number | null
  answeredCount?: number
  totalCount?: number
  highlight?: boolean
}

const TYPE_CONFIG: Record<AssignmentType, { label: string; icon: typeof BookOpen; bg: string }> = {
  quiz: { label: 'Trắc nghiệm', icon: BookOpen, bg: 'bg-status-info-bg text-status-info' },
  essay: { label: 'Tự luận', icon: FileText, bg: 'bg-status-warning-bg text-status-warning' },
}

const STATUS_LABEL: Record<SubmissionStatus | 'not_started', string> = {
  not_started: 'Chưa làm',
  in_progress: 'Đang làm',
  submitted: 'Đã nộp',
  graded: 'Đã chấm',
}

const STATUS_STYLE: Record<SubmissionStatus | 'not_started', string> = {
  not_started: 'bg-status-neutral-bg text-status-neutral',
  in_progress: 'bg-status-info-bg text-status-info',
  submitted: 'bg-status-info-bg text-status-info',
  graded: 'bg-status-success-bg text-status-success',
}

function dueLabel(dueAt: string): { text: string; urgent: boolean } {
  const now = dayjs().tz(VN_TZ)
  const due = dayjs(dueAt).tz(VN_TZ)
  const diff = due.diff(now, 'day', true)
  if (diff < 0) return { text: 'Quá hạn', urgent: true }
  if (diff < 1) return { text: 'Còn < 1 ngày', urgent: true }
  return { text: `Còn ${Math.ceil(diff)} ngày`, urgent: false }
}

function ctaLabel(status: SubmissionStatus | 'not_started'): string {
  switch (status) {
    case 'not_started': return 'Bắt đầu'
    case 'in_progress': return 'Làm tiếp'
    case 'submitted': return 'Xem bài'
    case 'graded': return 'Xem điểm'
  }
}

export function TheBaiTap({
  id,
  title,
  type,
  subject,
  dueAt,
  status,
  isLate,
  score,
  maxScore,
  answeredCount,
  totalCount,
  highlight,
}: TheBaiTapProps) {
  const cfg = TYPE_CONFIG[type]
  const Icon = cfg.icon
  const due = dueLabel(dueAt)
  const progress = totalCount && totalCount > 0 ? ((answeredCount ?? 0) / totalCount) * 100 : 0
  const displayStatus = isLate && (status === 'submitted' || status === 'graded') ? 'Nộp muộn' : STATUS_LABEL[status]

  return (
    <Link
      to={`/student/assignments/${id}`}
      className={cn(
        'group block rounded-[2rem] bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)] transition-all hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-12px_rgba(41,37,36,.18)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral-dark',
        highlight && 'ring-2 ring-coral-mist',
      )}
    >
      {/* Top row: type icon + labels */}
      <div className="flex items-start gap-3">
        <div className={cn('grid size-14 shrink-0 place-items-center rounded-2xl', cfg.bg)}>
          <Icon className="size-6" />
        </div>
        <div className="min-w-0 flex-1">
          {/* Meta labels */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className={cn('rounded-full px-2.5 py-0.5 font-medium', cfg.bg)}>{cfg.label}</span>
            {subject && <span className="text-muted-warm">{subject}</span>}
            <span className="text-muted-warm">·</span>
            <span className={cn('font-medium', due.urgent ? 'text-status-danger' : 'text-muted-warm')}>
              {due.text}
            </span>
          </div>

          {/* Title */}
          <h3 className="mt-1.5 text-base font-bold leading-snug text-ink group-hover:text-coral-dark transition-colors">
            {title}
          </h3>

          {/* Due date full */}
          <p className="mt-0.5 text-xs text-muted-warm">Hạn: {formatDateTime(dueAt)}</p>
        </div>
      </div>

      {/* Progress bar + status */}
      <div className="mt-4 flex items-center gap-3">
        <div className="flex-1">
          {totalCount != null && totalCount > 0 && (
            <>
              <div className="h-2 overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full rounded-full bg-coral transition-all duration-700"
                  style={{ width: `${Math.min(progress, 100)}%` }}
                />
              </div>
              <p className="mt-1 text-xs tabular-nums text-muted-warm">
                {answeredCount ?? 0}/{totalCount} câu
              </p>
            </>
          )}
          {status === 'graded' && score != null && maxScore != null && (
            <p className="text-lg font-bold tabular-nums text-status-success">
              {score}/{maxScore}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium', STATUS_STYLE[status])}>
            {displayStatus}
          </span>
          <span className="rounded-full bg-coral px-4 py-2 text-sm font-medium text-ink transition-colors group-hover:bg-coral/90">
            {ctaLabel(status)}
          </span>
        </div>
      </div>
    </Link>
  )
}
