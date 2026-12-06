import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { MathContent } from '../../components/MathContent'
import { ConfirmDialog } from '../../components/Modal'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { Alert, Button } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import {
  getQuizForTaking,
  saveAnswer,
  submitQuiz,
  type AnswerPayload,
  type QuizAnswerState,
  type QuizForTaking,
} from '../../lib/api/assignments'
import { formatCountdown, formatScore, quizDeadline, seededShuffle } from '../../lib/assignments'
import { cn } from '../../lib/cn'
import { FriendlyError, toFriendlyError } from '../../lib/errors'
import type { QuestionKind } from '../../lib/types'

type SaveState = 'saving' | 'saved' | 'error'
const LETTERS = 'ABCDEFGHIJ'

const EMPTY_ANSWER: QuizAnswerState = { selected_choice_ids: [], tf_answers: {}, text_answer: '' }

function isAnswered(kind: QuestionKind, a: QuizAnswerState | undefined): boolean {
  if (!a) return false
  switch (kind) {
    case 'multiple_choice':
      return a.selected_choice_ids.length > 0
    case 'true_false':
      return Object.keys(a.tf_answers).length > 0
    case 'short_answer':
      return a.text_answer.trim().length > 0
    default:
      return false
  }
}

export default function TakeQuiz() {
  const { assignmentId = '', submissionId = '' } = useParams()
  const loader = useCallback(() => getQuizForTaking(submissionId), [submissionId])
  const { data, error, loading, reload } = useAsyncData(loader)

  if (loading && data === undefined) {
    return (
      <LoadingBlock label="Đang tải đề…">
        <Skeleton className="h-12" />
        <div className="mt-4 space-y-3">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      </LoadingBlock>
    )
  }
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!data || data.assignment.id !== assignmentId) {
    return (
      <EmptyState
        title="Không tìm thấy bài làm"
        action={
          <Link to="/student/assignments" className="text-sm font-medium text-coral-dark hover:underline">
            Về danh sách bài tập
          </Link>
        }
      />
    )
  }
  if (data.submission.status !== 'in_progress') {
    return <Navigate to={`/student/assignments/${assignmentId}/review/${submissionId}`} replace />
  }
  return <QuizRunner data={data} />
}

function QuizRunner({ data }: { data: QuizForTaking }) {
  const navigate = useNavigate()
  const { submission, assignment } = data
  const reviewPath = `/student/assignments/${assignment.id}/review/${submission.id}`

  const questions = useMemo(() => {
    const qs = assignment.shuffle ? seededShuffle(data.questions, submission.id) : data.questions
    return qs.map((q) => ({
      ...q,
      // Không xáo thứ tự ý a–d của câu đúng/sai
      choices: assignment.shuffle && q.kind !== 'true_false' ? seededShuffle(q.choices, submission.id + q.id) : q.choices,
    }))
  }, [data.questions, assignment.shuffle, submission.id])

  const [answers, setAnswers] = useState<Record<string, QuizAnswerState>>(data.answers)
  const answersRef = useRef(answers)
  answersRef.current = answers

  const [saveState, setSaveState] = useState<Record<string, SaveState>>({})
  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const submittingRef = useRef(false)

  // ---------------- lưu tự động
  const queues = useRef(new Map<string, Promise<void>>())
  const pending = useRef(new Map<string, AnswerPayload>())
  const debounceTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const textDirty = useRef(new Set<string>())

  const persist = useCallback(
    (questionId: string, payload: AnswerPayload) => {
      pending.current.set(questionId, payload)
      textDirty.current.delete(questionId)
      setSaveState((s) => ({ ...s, [questionId]: 'saving' }))
      const prev = queues.current.get(questionId) ?? Promise.resolve()
      const next = prev.then(async () => {
        const value = pending.current.get(questionId)
        if (value === undefined) return
        pending.current.delete(questionId)
        try {
          await saveAnswer(submission.id, questionId, value)
          if (!pending.current.has(questionId)) setSaveState((s) => ({ ...s, [questionId]: 'saved' }))
        } catch (e) {
          console.error(e)
          if (!pending.current.has(questionId)) pending.current.set(questionId, value)
          setSaveState((s) => ({ ...s, [questionId]: 'error' }))
        }
      })
      queues.current.set(questionId, next)
    },
    [submission.id],
  )

  const flushAll = useCallback(async () => {
    // Flush debounced text saves
    for (const timer of debounceTimers.current.values()) clearTimeout(timer)
    debounceTimers.current.clear()
    for (const qid of textDirty.current) {
      const text = answersRef.current[qid]?.text_answer ?? ''
      persist(qid, { text_answer: text })
    }
    textDirty.current.clear()

    await Promise.all(queues.current.values())
    const failed = [...pending.current.entries()]
    for (const [qid, payload] of failed) persist(qid, payload)
    await Promise.all(queues.current.values())
  }, [persist])

  // ---- Nhiều lựa chọn
  const chooseMC = (questionId: string, choiceId: string, multiple: boolean, checked: boolean) => {
    const current = answers[questionId]?.selected_choice_ids ?? []
    const next = multiple
      ? checked
        ? [...new Set([...current, choiceId])]
        : current.filter((id) => id !== choiceId)
      : [choiceId]
    setAnswers((a) => ({ ...a, [questionId]: { ...(a[questionId] ?? EMPTY_ANSWER), selected_choice_ids: next } }))
    persist(questionId, { selected_choice_ids: next })
  }

  // ---- Đúng/Sai
  const chooseTF = (questionId: string, choiceId: string, value: boolean) => {
    const current = answers[questionId]?.tf_answers ?? {}
    const next = { ...current, [choiceId]: value }
    setAnswers((a) => ({ ...a, [questionId]: { ...(a[questionId] ?? EMPTY_ANSWER), tf_answers: next } }))
    persist(questionId, { tf_answers: next })
  }

  // ---- Trả lời ngắn (debounce 1s)
  const typeAnswer = (questionId: string, text: string) => {
    setAnswers((a) => ({ ...a, [questionId]: { ...(a[questionId] ?? EMPTY_ANSWER), text_answer: text } }))
    textDirty.current.add(questionId)
    const existing = debounceTimers.current.get(questionId)
    if (existing) clearTimeout(existing)
    debounceTimers.current.set(
      questionId,
      setTimeout(() => {
        debounceTimers.current.delete(questionId)
        textDirty.current.delete(questionId)
        persist(questionId, { text_answer: text })
      }, 1000),
    )
  }

  const doSubmit = useCallback(
    async (auto: boolean) => {
      if (submittingRef.current) return
      submittingRef.current = true
      setSubmitting(true)
      setSubmitError(null)
      try {
        await flushAll()
        await submitQuiz(submission.id)
        navigate(reviewPath, { replace: true, state: { justSubmitted: true, auto } })
      } catch (e) {
        console.error(e)
        if (e instanceof FriendlyError && e.code === 'already_submitted') {
          navigate(reviewPath, { replace: true })
          return
        }
        setSubmitError(toFriendlyError(e))
        submittingRef.current = false
        setSubmitting(false)
      }
    },
    [flushAll, navigate, reviewPath, submission.id],
  )

  // ---------------- đồng hồ (tách thành component riêng, xem CountdownTimer bên dưới)
  const deadline = useMemo(() => quizDeadline(assignment, submission.started_at), [assignment, submission.started_at])
  const [timeUp, setTimeUp] = useState(false)
  const doSubmitRef = useRef(doSubmit)
  useEffect(() => { doSubmitRef.current = doSubmit }, [doSubmit])
  const handleTimeUp = useCallback(() => {
    setTimeUp(true)
    void doSubmitRef.current(true)
  }, [])

  const answeredCount = questions.filter((q) => isAnswered(q.kind, answers[q.id])).length
  const unanswered = questions.length - answeredCount
  const hasSaveErrors = Object.values(saveState).includes('error')
  const disabled = submitting || timeUp

  const scrollTo = (index: number) => {
    const el = document.getElementById(`question-${index}`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    el?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true })
  }

  return (
    <div className="pb-8">
      {/* Thanh trạng thái dính dưới header */}
      <div className="sticky top-14 z-10 -mx-4 mb-4 border-b border-border-warm bg-[rgba(253,252,248,.95)] px-4 py-2 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{assignment.title}</p>
            <p className="text-xs text-muted-warm">
              Đã trả lời {answeredCount}/{questions.length} · {formatScore(assignment.max_score)} điểm
            </p>
          </div>
          <CountdownTimer deadline={deadline} onTimeUp={handleTimeUp} />
          <Button onClick={() => setConfirming(true)} disabled={disabled} className="shrink-0">
            Nộp bài
          </Button>
        </div>
      </div>

      {timeUp && (
        <div className="mb-4">
          <Alert kind="info">Hết giờ làm bài. Đang nộp bài…</Alert>
        </div>
      )}
      {submitError && (
        <div className="mb-4">
          <Alert>
            {submitError}{' '}
            <button type="button" className="font-medium underline" onClick={() => doSubmit(timeUp)}>
              Thử nộp lại
            </button>
          </Alert>
        </div>
      )}

      <ol className="space-y-4">
        {questions.map((q, i) => {
          const ans = answers[q.id] ?? EMPTY_ANSWER
          const state = saveState[q.id]
          return (
            <li key={q.id} id={`question-${i}`} className="scroll-mt-32">
              <fieldset className="rounded-[2rem] border border-border-warm bg-white p-4 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]" disabled={disabled}>
                <legend className="sr-only">Câu {i + 1}</legend>
                <QuestionHeader index={i} content={q.content} points={q.points} />

                {q.kind === 'multiple_choice' && q.multiple_correct && (
                  <p className="mt-1 text-xs font-medium text-coral-dark">Chọn tất cả đáp án đúng</p>
                )}

                <div className="mt-3 space-y-2">
                  {q.kind === 'multiple_choice' && (
                    <MultipleChoiceInput
                      question={q}
                      selected={ans.selected_choice_ids}
                      onChoose={(choiceId, checked) => chooseMC(q.id, choiceId, q.multiple_correct, checked)}
                    />
                  )}
                  {q.kind === 'true_false' && (
                    <TrueFalseInput
                      choices={q.choices}
                      tfAnswers={ans.tf_answers}
                      onChoose={(choiceId, value) => chooseTF(q.id, choiceId, value)}
                    />
                  )}
                  {q.kind === 'short_answer' && (
                    <ShortAnswerInput
                      value={ans.text_answer}
                      onChange={(text) => typeAnswer(q.id, text)}
                    />
                  )}
                </div>

                <p className="mt-2 h-5 text-xs" aria-live="polite">
                  {state === 'saving' && <span className="text-muted-warm">Đang lưu…</span>}
                  {state === 'saved' && <span className="text-status-success">Đã lưu</span>}
                  {state === 'error' && (
                    <span className="text-status-danger">
                      Chưa lưu được (kiểm tra mạng).{' '}
                      <button
                        type="button"
                        className="font-medium underline"
                        onClick={() => {
                          const a = answersRef.current[q.id]
                          if (!a) return
                          if (q.kind === 'multiple_choice') persist(q.id, { selected_choice_ids: a.selected_choice_ids })
                          else if (q.kind === 'true_false') persist(q.id, { tf_answers: a.tf_answers })
                          else if (q.kind === 'short_answer') persist(q.id, { text_answer: a.text_answer })
                        }}
                      >
                        Thử lại
                      </button>
                    </span>
                  )}
                </p>
              </fieldset>
            </li>
          )
        })}
      </ol>

      <nav aria-label="Danh sách câu hỏi" className="mt-6 rounded-[2rem] border border-border-warm bg-white p-4">
        <p className="mb-2 text-sm font-medium text-ink/80">Chuyển nhanh tới câu</p>
        <ul className="grid grid-cols-8 gap-1.5 sm:grid-cols-12">
          {questions.map((q, i) => {
            const answered = isAnswered(q.kind, answers[q.id])
            return (
              <li key={q.id}>
                <button
                  type="button"
                  onClick={() => scrollTo(i)}
                  aria-label={`Câu ${i + 1}${answered ? ', đã trả lời' : ', chưa trả lời'}`}
                  className={cn(
                    'flex size-10 w-full items-center justify-center rounded-full text-sm font-medium tabular-nums',
                    answered ? 'bg-coral text-ink' : 'border border-border-warm bg-white text-ink/80 hover:bg-kem',
                    saveState[q.id] === 'error' && 'ring-2 ring-status-danger',
                  )}
                >
                  {i + 1}
                </button>
              </li>
            )
          })}
        </ul>
        <Button onClick={() => setConfirming(true)} disabled={disabled} className="mt-4 w-full">
          Nộp bài
        </Button>
      </nav>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Nộp bài?"
        confirmLabel="Nộp bài"
        onConfirm={() => doSubmit(false)}
      >
        {unanswered > 0 ? (
          <p>
            Em còn <strong>{unanswered} câu chưa trả lời</strong>. Câu bỏ trống được 0 điểm.
          </p>
        ) : (
          <p>Em đã trả lời tất cả {questions.length} câu.</p>
        )}
        {hasSaveErrors && <p className="text-status-danger">Một số câu chưa lưu được. Hệ thống sẽ thử lưu lại trước khi nộp.</p>}
        <p>Sau khi nộp, em không thể sửa bài lần này nữa.</p>
      </ConfirmDialog>
    </div>
  )
}

// ------------------------------------------------------------------ Đồng hồ đếm ngược (component riêng, không làm re-render câu hỏi)

function CountdownTimer({
  deadline,
  onTimeUp,
}: {
  deadline: ReturnType<typeof quizDeadline>
  onTimeUp: () => void
}) {
  const [now, setNow] = useState(() => Date.now())
  const firedRef = useRef(false)
  useEffect(() => {
    if (!deadline) return
    firedRef.current = false
    const tick = () => {
      const t = Date.now()
      setNow(t)
      if (t >= deadline.valueOf() && !firedRef.current) {
        firedRef.current = true
        onTimeUp()
      }
    }
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [deadline, onTimeUp])

  if (!deadline) return null
  const remaining = Math.max(0, deadline.valueOf() - now)
  const warning =
    remaining <= 60_000 ? 'Còn dưới 1 phút!' : remaining <= 5 * 60_000 ? 'Còn dưới 5 phút.' : ''

  return (
    <>
      <div
        className={cn(
          'rounded-lg px-3 py-1 font-semibold whitespace-nowrap tabular-nums',
          remaining >= 86_400_000 ? 'text-sm' : 'font-mono text-lg',
          remaining <= 60_000
            ? 'bg-status-danger text-white'
            : remaining <= 5 * 60_000
              ? 'bg-amber-100 text-amber-900'
              : 'bg-secondary text-ink',
        )}
        aria-label={`Thời gian còn lại ${formatCountdown(remaining)}`}
        role="timer"
      >
        {formatCountdown(remaining)}
      </div>
      <p className="sr-only" aria-live="assertive">
        {warning}
      </p>
    </>
  )
}

// ------------------------------------------------------------------ Tiêu đề câu hỏi (memo để ảnh/KaTeX không vẽ lại)

const QuestionHeader = memo(function QuestionHeader({
  index,
  content,
  points,
}: {
  index: number
  content: string
  points: number
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 flex-1 font-medium text-ink [overflow-wrap:anywhere]">
        <span className="text-muted-warm">Câu {index + 1}. </span>
        <MathContent className="inline">{content}</MathContent>
      </div>
      <span className="shrink-0 text-xs text-muted-warm tabular-nums">{formatScore(points)} đ</span>
    </div>
  )
})

// ------------------------------------------------------------------ Nhiều lựa chọn

function MultipleChoiceInput({
  question,
  selected,
  onChoose,
}: {
  question: { id: string; multiple_correct: boolean; choices: Array<{ id: string; content: string }> }
  selected: string[]
  onChoose: (choiceId: string, checked: boolean) => void
}) {
  return (
    <>
      {question.choices.map((c, ci) => {
        const checked = selected.includes(c.id)
        return (
          <label
            key={c.id}
            className={cn(
              'flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border px-3 py-3 text-base transition-colors sm:text-sm',
              'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-coral-dark',
              checked ? 'border-coral bg-coral-mist' : 'border-border-warm hover:bg-kem',
            )}
          >
            <input
              type={question.multiple_correct ? 'checkbox' : 'radio'}
              name={`q-${question.id}`}
              value={c.id}
              checked={checked}
              onChange={(e) => onChoose(c.id, e.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-coral"
            />
            <span className="font-semibold text-muted-warm">{LETTERS[ci]}.</span>
            <span className="flex-1 [overflow-wrap:anywhere]">
              <MathContent>{c.content}</MathContent>
            </span>
          </label>
        )
      })}
    </>
  )
}

// ------------------------------------------------------------------ Đúng/Sai

function TrueFalseInput({
  choices,
  tfAnswers,
  onChoose,
}: {
  choices: Array<{ id: string; content: string }>
  tfAnswers: Record<string, boolean>
  onChoose: (choiceId: string, value: boolean) => void
}) {
  return (
    <>
      {choices.map((c, ci) => {
        const value = tfAnswers[c.id]
        const answered = value !== undefined
        return (
          <div
            key={c.id}
            className={cn(
              'flex min-h-12 items-center gap-3 rounded-xl border px-3 py-3 text-base transition-colors sm:text-sm',
              answered ? 'border-coral bg-coral-mist' : 'border-border-warm',
            )}
          >
            <span className="font-semibold text-muted-warm">{LETTERS[ci]}.</span>
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <MathContent>{c.content}</MathContent>
            </span>
            <div className="flex shrink-0 gap-1">
              <button
                type="button"
                onClick={() => onChoose(c.id, true)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                  value === true
                    ? 'bg-status-success text-white'
                    : 'border border-border-warm bg-white text-ink/70 hover:bg-status-success-bg',
                )}
              >
                Đúng
              </button>
              <button
                type="button"
                onClick={() => onChoose(c.id, false)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                  value === false
                    ? 'bg-status-danger text-white'
                    : 'border border-border-warm bg-white text-ink/70 hover:bg-status-danger-bg',
                )}
              >
                Sai
              </button>
            </div>
          </div>
        )
      })}
    </>
  )
}

// ------------------------------------------------------------------ Trả lời ngắn

function ShortAnswerInput({
  value,
  onChange,
}: {
  value: string
  onChange: (text: string) => void
}) {
  return (
    <div>
      <label className="block text-sm text-muted-warm mb-1.5">Nhập đáp án</label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Gõ đáp án tại đây…"
        className={cn(
          'w-full rounded-xl border px-4 py-3 text-base text-ink transition-colors sm:text-sm',
          'placeholder:text-muted-warm/50 focus:border-coral focus:outline-none focus:ring-2 focus:ring-coral/30',
          value.trim() ? 'border-coral bg-coral-mist' : 'border-border-warm bg-white',
        )}
        autoComplete="off"
      />
    </div>
  )
}
