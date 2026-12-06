import {
  ATTENDANCE_ORDER,
  ATTENDANCE_SHORT_LABELS,
  ATTENDANCE_STYLES,
  formatRate,
  type AttendanceCounts,
} from '../../lib/attendance'
import { cn } from '../../lib/cn'
import { ATTENDANCE_STATUS_LABELS, type AttendanceStatus } from '../../lib/types'

/** Nhãn trạng thái điểm danh có màu */
export function AttendanceBadge({ status }: { status: AttendanceStatus }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        ATTENDANCE_STYLES[status].badge,
      )}
    >
      {ATTENDANCE_STATUS_LABELS[status]}
    </span>
  )
}

/** Nhóm 4 nút chọn trạng thái (radio gốc → dùng được phím mũi tên, trình đọc màn hình) */
export function AttendanceToggle({
  name,
  studentName,
  value,
  onChange,
  disabled,
}: {
  /** name của nhóm radio, duy nhất mỗi học sinh */
  name: string
  studentName: string
  value: AttendanceStatus
  onChange: (status: AttendanceStatus) => void
  disabled?: boolean
}) {
  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className="sr-only">Điểm danh {studentName}</legend>
      <div className="grid grid-cols-4 gap-1 sm:flex sm:gap-1.5">
        {ATTENDANCE_ORDER.map((status) => {
          const selected = value === status
          return (
            <label
              key={status}
              className={cn(
                'flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-1 text-center text-xs leading-tight font-medium transition-colors select-none sm:px-3 sm:text-sm',
                'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-coral-dark',
                selected
                  ? ATTENDANCE_STYLES[status].selected
                  : 'border-border-warm bg-white text-ink/80 hover:bg-kem',
              )}
            >
              <input
                type="radio"
                name={name}
                value={status}
                checked={selected}
                onChange={() => onChange(status)}
                className="sr-only"
              />
              <span className="sm:hidden">{ATTENDANCE_SHORT_LABELS[status]}</span>
              <span className="hidden sm:inline">{ATTENDANCE_STATUS_LABELS[status]}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

/** Dòng tóm tắt số lượng: "25 có mặt · 1 muộn · 2 vắng" */
export function AttendanceSummary({ counts, className }: { counts: AttendanceCounts; className?: string }) {
  if (counts.total === 0) {
    return <span className={cn('text-amber-700', className)}>Chưa điểm danh</span>
  }
  const parts = [
    `${counts.present} có mặt`,
    counts.late && `${counts.late} muộn`,
    counts.excused && `${counts.excused} có phép`,
    counts.absent && `${counts.absent} không phép`,
  ].filter(Boolean)
  return <span className={cn('text-muted-warm', className)}>{parts.join(' · ')}</span>
}

/** Ô thống kê chuyên cần */
export function RateText({ rate }: { rate: number | null }) {
  return (
    <span
      className={cn(
        'font-semibold tabular-nums',
        rate === null ? 'text-muted-warm/60' : rate >= 0.9 ? 'text-status-success' : rate >= 0.8 ? 'text-amber-700' : 'text-status-danger',
      )}
    >
      {formatRate(rate)}
    </span>
  )
}
