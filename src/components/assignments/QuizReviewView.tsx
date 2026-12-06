import type { QuizReview } from '../../lib/api/assignments'
import { formatScore } from '../../lib/assignments'
import { cn } from '../../lib/cn'
import { formatDateTime } from '../../lib/date'
import { MathContent } from '../MathContent'
import { SubmissionStatusBadge } from './Badges'

const LETTERS = 'ABCDEFGHIJ'

export function QuizReviewView({
  review,
  headingLevel = 2,
  selectedLabel = 'Em chọn',
}: {
  review: QuizReview
  headingLevel?: 2 | 3
  selectedLabel?: string
}) {
  const H = headingLevel === 2 ? 'h2' : 'h3'
  const correctCount = review.questions.filter((q) => q.correct === true).length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[2rem] border border-border-warm bg-white p-4 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
        <div>
          <p className="text-sm text-muted-warm">Điểm lượt {review.attempt_no}</p>
          <p className="text-3xl font-bold text-ink tabular-nums">
            {formatScore(review.score)}
            <span className="text-lg font-normal text-muted-warm"> / {formatScore(review.max_score)}</span>
          </p>
        </div>
        <div className="ml-auto text-right text-sm text-muted-warm">
          <SubmissionStatusBadge status={review.status} />
          {review.submitted_at && <p className="mt-1">Nộp lúc {formatDateTime(review.submitted_at)}</p>}
          {review.reveal && (
            <p>
              Đúng {correctCount}/{review.questions.length} câu
            </p>
          )}
        </div>
      </div>

      {!review.reveal && (
        <div role="status" className="rounded-2xl border border-status-info-bg bg-status-info-bg/40 px-4 py-3 text-sm text-status-info">
          {review.show_answers === 'after_due'
            ? `Đáp án sẽ được hiện sau hạn nộp (${formatDateTime(review.due_at)}).`
            : 'Giáo viên không công bố đáp án cho bài này.'}
        </div>
      )}

      <ol className="space-y-3">
        {review.questions.map((q, i) => (
          <li
            key={q.id}
            className={cn(
              'rounded-2xl border bg-white p-4',
              q.correct === true && 'border-status-success-bg',
              q.correct === false && 'border-status-danger-bg',
              q.correct === null && 'border-border-warm',
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <H className="min-w-0 flex-1 font-medium text-ink [overflow-wrap:anywhere]">
                <span className="text-muted-warm">Câu {i + 1}. </span>
                <MathContent className="inline">{q.content}</MathContent>
              </H>
              <span className="shrink-0 text-sm text-muted-warm tabular-nums">
                {q.points_awarded !== null && q.points_awarded !== undefined
                  ? `${formatScore(q.points_awarded)}/${formatScore(q.points)} đ`
                  : q.correct === null
                    ? `${formatScore(q.points)} đ`
                    : `${q.correct ? formatScore(q.points) : '0'}/${formatScore(q.points)} đ`}
              </span>
            </div>

            {q.kind === 'multiple_choice' && q.multiple_correct && (
              <p className="mt-0.5 text-xs text-muted-warm">Câu nhiều đáp án đúng</p>
            )}
            {q.kind === 'true_false' && (
              <p className="mt-0.5 text-xs text-muted-warm">Đúng/Sai</p>
            )}
            {q.kind === 'short_answer' && (
              <p className="mt-0.5 text-xs text-muted-warm">Trả lời ngắn</p>
            )}

            {q.correct !== null && (
              <p className={cn('mt-1 text-sm font-medium',
                isPartialCredit(q) ? 'text-status-warning' : q.correct ? 'text-status-success' : 'text-status-danger',
              )}>
                {isPartialCredit(q)
                  ? '△ Đúng một phần'
                  : q.correct
                    ? '✓ Đúng'
                    : isUnanswered(q) ? '✗ Chưa trả lời' : '✗ Sai'}
              </p>
            )}

            {/* Nội dung câu trả lời theo loại */}
            {q.kind === 'multiple_choice' && (
              <MCReview q={q} selectedLabel={selectedLabel} />
            )}
            {q.kind === 'true_false' && (
              <TFReview q={q} selectedLabel={selectedLabel} />
            )}
            {q.kind === 'short_answer' && (
              <SAReview q={q} selectedLabel={selectedLabel} />
            )}

            {q.explanation && review.reveal && (
              <div className="mt-3 rounded-xl border border-border-warm bg-kem p-3">
                <p className="mb-1 text-xs font-semibold text-muted-warm">Lời giải</p>
                <div className="text-sm text-ink [overflow-wrap:anywhere]">
                  <MathContent>{q.explanation}</MathContent>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}

type ReviewQ = QuizReview['questions'][number]

function isPartialCredit(q: ReviewQ): boolean {
  return q.points_awarded !== null && q.points_awarded !== undefined
    && q.points_awarded > 0 && q.points_awarded < q.points
}

function isUnanswered(q: ReviewQ): boolean {
  if (q.kind === 'true_false') return !q.tf_answers || Object.keys(q.tf_answers).length === 0
  if (q.kind === 'short_answer') return !q.text_answer?.trim()
  return q.selected.length === 0
}

function MCReview({ q, selectedLabel }: { q: ReviewQ; selectedLabel: string }) {
  return (
    <ul className="mt-3 space-y-1.5">
      {q.choices.map((c, ci) => {
        const selected = q.selected.includes(c.id)
        return (
          <li
            key={c.id}
            className={cn(
              'flex items-start gap-2 rounded-lg border px-3 py-2 text-sm',
              c.is_correct === true
                ? 'border-status-success-bg bg-status-success-bg/40'
                : selected && c.is_correct === false
                  ? 'border-status-danger-bg bg-status-danger-bg/40'
                  : selected
                    ? 'border-coral/40 bg-coral-mist'
                    : 'border-border-warm',
            )}
          >
            <span className="font-semibold text-muted-warm">{LETTERS[ci]}.</span>
            <span className="flex-1 [overflow-wrap:anywhere]">
              <MathContent>{c.content}</MathContent>
            </span>
            <span className="flex shrink-0 gap-1 text-xs">
              {selected && <span className="rounded bg-white px-1.5 py-0.5 font-medium text-ink/80 ring-1 ring-border-warm">{selectedLabel}</span>}
              {c.is_correct === true && (
                <span className="rounded bg-emerald-600 px-1.5 py-0.5 font-medium text-white">Đáp án đúng</span>
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function TFReview({ q, selectedLabel }: { q: ReviewQ; selectedLabel: string }) {
  const tf = q.tf_answers ?? {}
  return (
    <ul className="mt-3 space-y-1.5">
      {q.choices.map((c, ci) => {
        const studentAnswer = tf[c.id]
        const answered = studentAnswer !== undefined
        const isCorrectAnswer = c.is_correct
        const studentCorrect = answered && isCorrectAnswer !== null && studentAnswer === isCorrectAnswer

        return (
          <li
            key={c.id}
            className={cn(
              'flex items-center gap-2 rounded-lg border px-3 py-2 text-sm',
              isCorrectAnswer !== null && answered
                ? studentCorrect
                  ? 'border-status-success-bg bg-status-success-bg/40'
                  : 'border-status-danger-bg bg-status-danger-bg/40'
                : 'border-border-warm',
            )}
          >
            <span className="font-semibold text-muted-warm">{LETTERS[ci]}.</span>
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <MathContent>{c.content}</MathContent>
            </span>
            <span className="flex shrink-0 items-center gap-2 text-xs">
              {answered && (
                <span className={cn(
                  'rounded px-1.5 py-0.5 font-medium ring-1',
                  studentAnswer ? 'bg-white text-status-success ring-status-success-bg' : 'bg-white text-status-danger ring-status-danger-bg',
                )}>
                  {selectedLabel}: {studentAnswer ? 'Đúng' : 'Sai'}
                </span>
              )}
              {isCorrectAnswer !== null && (
                <span className="rounded bg-emerald-600 px-1.5 py-0.5 font-medium text-white">
                  Đáp án: {isCorrectAnswer ? 'Đúng' : 'Sai'}
                </span>
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function SAReview({ q, selectedLabel }: { q: ReviewQ; selectedLabel: string }) {
  const text = q.text_answer?.trim()
  return (
    <div className="mt-3 space-y-2">
      <div className={cn(
        'rounded-lg border px-3 py-2 text-sm',
        text
          ? q.correct === true
            ? 'border-status-success-bg bg-status-success-bg/40'
            : q.correct === false
              ? 'border-status-danger-bg bg-status-danger-bg/40'
              : 'border-coral/40 bg-coral-mist'
          : 'border-border-warm',
      )}>
        <span className="text-xs font-medium text-muted-warm">{selectedLabel}: </span>
        <span className="text-ink">{text || <em className="text-muted-warm">Chưa trả lời</em>}</span>
      </div>
      {q.accepted_answers.length > 0 && (
        <div className="rounded-lg border border-status-success-bg bg-status-success-bg/40 px-3 py-2 text-sm">
          <span className="text-xs font-medium text-muted-warm">Đáp án chấp nhận: </span>
          <span className="font-medium text-status-success">{q.accepted_answers.join(' hoặc ')}</span>
        </div>
      )}
    </div>
  )
}
