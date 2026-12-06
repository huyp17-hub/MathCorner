import { dayjs, VN_TZ } from './date'
import type { AttendanceStatus } from './types'

/** Thứ tự hiển thị các lựa chọn khi điểm danh */
export const ATTENDANCE_ORDER: AttendanceStatus[] = ['present', 'late', 'excused', 'absent']

/** Nhãn ngắn cho nút trên điện thoại */
export const ATTENDANCE_SHORT_LABELS: Record<AttendanceStatus, string> = {
  present: 'Có mặt',
  late: 'Đi muộn',
  excused: 'Có phép',
  absent: 'Không phép',
}

/** Màu (class Tailwind) cho từng trạng thái */
export const ATTENDANCE_STYLES: Record<AttendanceStatus, { badge: string; selected: string }> = {
  present: {
    badge: 'bg-status-success-bg text-status-success ring-status-success-bg',
    selected: 'border-status-success bg-status-success text-white',
  },
  late: {
    badge: 'bg-status-warning-bg text-status-warning ring-status-warning-bg',
    selected: 'border-amber-500 bg-amber-500 text-white',
  },
  excused: {
    badge: 'bg-status-info-bg text-status-info ring-status-info-bg',
    selected: 'border-status-info bg-status-info text-white',
  },
  absent: {
    badge: 'bg-status-danger-bg text-status-danger ring-status-danger-bg',
    selected: 'border-status-danger bg-status-danger text-white',
  },
}

export interface AttendanceCounts {
  present: number
  late: number
  excused: number
  absent: number
  /** Số buổi đã được điểm danh */
  total: number
  /** Tổng số buổi vắng (có phép + không phép) */
  absences: number
  /** Tỉ lệ chuyên cần 0..1 = (có mặt + đi muộn) / tổng; null nếu chưa có buổi nào */
  rate: number | null
}

export function countAttendance(statuses: Iterable<AttendanceStatus>): AttendanceCounts {
  const c = { present: 0, late: 0, excused: 0, absent: 0 }
  for (const s of statuses) c[s]++
  const total = c.present + c.late + c.excused + c.absent
  return {
    ...c,
    total,
    absences: c.excused + c.absent,
    rate: total === 0 ? null : (c.present + c.late) / total,
  }
}

export function formatRate(rate: number | null): string {
  if (rate === null) return '—'
  return `${Math.round(rate * 1000) / 10}%`.replace('.', ',')
}

/** Ngày hôm nay theo giờ Việt Nam, dạng yyyy-MM-dd (dùng cho <input type="date">) */
export function todayVN(): string {
  return dayjs().tz(VN_TZ).format('YYYY-MM-DD')
}

/** Ngày của buổi học (cột date, không có giờ) → "Thứ Hai, 17/11/2026" */
export function formatSessionDate(date: string): string {
  const d = dayjs(date)
  const weekday = d.day() === 0 ? 'Chủ nhật' : `Thứ ${['', 'Hai', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy'][d.day()]}`
  return `${weekday}, ${d.format('DD/MM/YYYY')}`
}

/** Ngày yyyy-MM-dd → dd/MM/yyyy */
export function formatPlainDate(date: string): string {
  return dayjs(date).format('DD/MM/YYYY')
}

/** Học sinh vắng nhiều: từ 3 buổi vắng không phép, hoặc chuyên cần dưới 80% */
export function isConcerning(c: AttendanceCounts): boolean {
  return c.absent >= 3 || (c.rate !== null && c.total >= 3 && c.rate < 0.8)
}
