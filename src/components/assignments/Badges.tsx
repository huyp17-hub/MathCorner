import { ASSIGNMENT_TYPE_LABELS, STATUS_STYLES, type StudentAssignmentStatus } from '../../lib/assignments'
import { cn } from '../../lib/cn'
import { SUBMISSION_STATUS_LABELS, type AssignmentType } from '../../lib/types'

export function SubmissionStatusBadge({ status, className }: { status: StudentAssignmentStatus; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        STATUS_STYLES[status],
        className,
      )}
    >
      {SUBMISSION_STATUS_LABELS[status]}
    </span>
  )
}

export function AssignmentTypeBadge({ type }: { type: AssignmentType }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap',
        type === 'quiz' ? 'bg-violet-50 text-violet-700' : 'bg-teal-50 text-teal-700',
      )}
    >
      {ASSIGNMENT_TYPE_LABELS[type]}
    </span>
  )
}

export function OverdueBadge() {
  return (
    <span className="inline-flex items-center rounded-full bg-status-danger-bg px-2 py-0.5 text-xs font-medium whitespace-nowrap text-status-danger">
      Quá hạn
    </span>
  )
}
