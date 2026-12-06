import { dayjs } from './date'
import type { Assignment, ShowAnswersMode, Submission, SubmissionStatus } from './types'

export type StudentAssignmentStatus = SubmissionStatus | 'not_started'

export const ASSIGNMENT_TYPE_LABELS = { quiz: 'Trắc nghiệm', essay: 'Tự luận' } as const

export const SHOW_ANSWERS_LABELS: Record<ShowAnswersMode, string> = {
  after_submit: 'Ngay sau khi nộp bài',
  after_due: 'Sau khi hết hạn nộp',
  never: 'Không hiện đáp án',
}

export const STATUS_STYLES: Record<StudentAssignmentStatus, string> = {
  not_started: 'bg-secondary text-ink/80 ring-border-warm',
  in_progress: 'bg-coral-mist text-coral-dark ring-coral/30',
  submitted: 'bg-status-info-bg text-status-info ring-status-info-bg',
  graded: 'bg-status-success-bg text-status-success ring-status-success-bg',
}

/** Màu nhãn "Nộp muộn" (suy từ cờ is_late). */
export const LATE_STYLE = 'bg-amber-50 text-amber-800 ring-amber-200'

export type AssignmentWindow = 'upcoming' | 'open' | 'late_open' | 'closed'

/** Bài chưa mở / đang mở / quá hạn nhưng còn nộp muộn được / đã đóng */
export function assignmentWindow(a: Pick<Assignment, 'open_at' | 'due_at' | 'allow_late'>, now = dayjs()): AssignmentWindow {
  if (now.isBefore(a.open_at)) return 'upcoming'
  if (!now.isAfter(a.due_at)) return 'open'
  return a.allow_late ? 'late_open' : 'closed'
}

type SubLike = Pick<Submission, 'status' | 'score' | 'attempt_no' | 'submitted_at' | 'is_late'>

/**
 * Trạng thái tổng hợp của một học sinh với một bài (nhiều lượt làm):
 * đang làm > đã chấm > đã nộp > chưa làm. Nộp muộn là cờ is_late kèm theo.
 */
export function summarizeSubmissions<T extends SubLike>(subs: T[]): {
  status: StudentAssignmentStatus
  /** Điểm cao nhất trong các lượt đã có điểm */
  bestScore: number | null
  best: T | null
  latest: T | null
  attempts: number
  inProgress: T | null
  /** Lượt dùng để hiển thị có phải nộp muộn không */
  isLate: boolean
} {
  const inProgress = subs.find((s) => s.status === 'in_progress') ?? null
  const done = subs.filter((s) => s.status !== 'in_progress')
  const scored = done.filter((s) => s.score !== null)
  const best = scored.reduce<T | null>((b, s) => (b === null || Number(s.score) > Number(b.score) ? s : b), null)
  const latest = [...subs].sort((a, b) => b.attempt_no - a.attempt_no)[0] ?? null

  let status: StudentAssignmentStatus = 'not_started'
  if (inProgress) status = 'in_progress'
  else if (done.some((s) => s.status === 'graded')) status = 'graded'
  else if (done.some((s) => s.status === 'submitted')) status = 'submitted'

  const display = best ?? done[0] ?? null
  return {
    status,
    bestScore: best ? Number(best.score) : null,
    best: display,
    latest,
    attempts: subs.length,
    inProgress,
    isLate: display?.is_late ?? false,
  }
}

/** Hạn chót của một lượt làm trắc nghiệm (khớp hàm quiz_deadline phía server). null = không giới hạn */
export function quizDeadline(
  a: Pick<Assignment, 'time_limit_minutes' | 'allow_late' | 'due_at'>,
  startedAt: string,
): dayjs.Dayjs | null {
  const candidates: dayjs.Dayjs[] = []
  if (a.time_limit_minutes) candidates.push(dayjs(startedAt).add(a.time_limit_minutes, 'minute'))
  if (!a.allow_late) candidates.push(dayjs(a.due_at))
  if (candidates.length === 0) return null
  return candidates.reduce((min, d) => (d.isBefore(min) ? d : min))
}

/** 8.5 → "8,5"; null → "—" */
export function formatScore(score: number | string | null | undefined): string {
  if (score === null || score === undefined || score === '') return '—'
  const n = Number(score)
  return (Math.round(n * 100) / 100).toString().replace('.', ',')
}

/** "mm:ss", "h:mm:ss", hoặc "Còn 2 ngày 3 giờ" khi còn từ 24 giờ trở lên */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  if (total >= 86_400) {
    const days = Math.floor(total / 86_400)
    const hours = Math.floor((total % 86_400) / 3600)
    return `Còn ${days} ngày${hours ? ` ${hours} giờ` : ''}`
  }
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => n.toString().padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

// ---------------------------------------------------------------- xáo trộn có seed

function hashString(s: string): number {
  let h = 1779033703 ^ s.length
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  return h >>> 0
}

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Xáo trộn ổn định theo seed: cùng lượt làm → cùng thứ tự kể cả khi tải lại trang */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const rand = mulberry32(hashString(seed))
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
