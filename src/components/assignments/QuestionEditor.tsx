import { Download, Eye, EyeOff, FileSpreadsheet, ImagePlus, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useFieldArray, useFormContext, useWatch, type FieldError } from 'react-hook-form'
import { emptyQuestion, type AssignmentFormValues } from '../../lib/assignmentForm'
import { uploadQuestionImage } from '../../lib/api/questionMedia'
import { cn } from '../../lib/cn'
import { downloadTemplate, parseExcelFile, type ImportResult } from '../../lib/excelImport'
import { QUESTION_KIND_LABELS } from '../../lib/types'
import { MathContent } from '../MathContent'
import { Alert, Button, Input, Textarea } from '../ui'

/** Phần form chứa danh sách câu hỏi (dùng trong FormProvider của trang soạn bài) */
type QuestionsFormShape = AssignmentFormValues

const LETTERS = 'ABCDEFGHIJ'

export function QuestionEditor({ teacherId }: { teacherId: string }) {
  const { control } = useFormContext<QuestionsFormShape>()
  const { fields, append, remove, move } = useFieldArray({ control, name: 'questions' })
  const questions = useWatch({ control, name: 'questions' })
  const total = (questions ?? []).reduce((sum, q) => sum + (Number(String(q.points).replace(',', '.')) || 0), 0)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const handleExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const buf = await file.arrayBuffer()
      const result = parseExcelFile(buf)
      setImportResult(result)
    } catch {
      setImportResult({ questions: [], rows: [], hasErrors: true })
    }
    if (fileRef.current) fileRef.current.value = ''
  }

  const confirmImport = () => {
    if (!importResult) return
    for (const q of importResult.questions) append(q)
    setImportResult(null)
  }

  return (
    <section aria-labelledby="questions-title" className="space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="questions-title" className="text-lg font-bold text-ink">
          Câu hỏi <span className="font-normal text-muted-warm">({fields.length})</span>
        </h2>
        <p className="text-sm text-muted-warm">
          Tổng điểm: <strong className="tabular-nums">{String(Math.round(total * 100) / 100).replace('.', ',')}</strong>
        </p>
      </div>

      {/* Nhập từ Excel */}
      <div className="flex flex-wrap items-center gap-2">
        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleExcelFile} />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-warm bg-white px-4 text-sm font-medium text-ink hover:bg-kem"
        >
          <Upload className="size-4" strokeWidth={1.75} />
          Nhập từ Excel
        </button>
        <button
          type="button"
          onClick={downloadTemplate}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-warm bg-white px-4 text-sm font-medium text-muted-warm hover:bg-kem hover:text-ink"
        >
          <Download className="size-4" strokeWidth={1.75} />
          Tải file mẫu
        </button>
      </div>

      {importResult && <ExcelPreview result={importResult} onConfirm={confirmImport} onCancel={() => setImportResult(null)} />}

      <ol className="space-y-4">
        {fields.map((field, index) => (
          <li key={field.id}>
            <QuestionCard
              index={index}
              total={fields.length}
              teacherId={teacherId}
              onMoveUp={() => move(index, index - 1)}
              onMoveDown={() => move(index, index + 1)}
              onRemove={() => remove(index)}
            />
          </li>
        ))}
      </ol>

      <Button
        type="button"
        variant="secondary"
        className="w-full border-dashed"
        onClick={() => {
          append(emptyQuestion())
          setTimeout(() => document.getElementById(`q-${fields.length}-content`)?.focus(), 0)
        }}
      >
        + Thêm câu hỏi
      </Button>
    </section>
  )
}

function ExcelPreview({
  result,
  onConfirm,
  onCancel,
}: {
  result: ImportResult
  onConfirm: () => void
  onCancel: () => void
}) {
  const validCount = result.questions.length
  const errorCount = result.rows.filter((r) => r.errors.length > 0).length

  return (
    <div className="rounded-2xl border border-border-warm bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <FileSpreadsheet className="size-5 text-coral" strokeWidth={1.75} />
        <h3 className="font-semibold text-ink">Xem trước nhập Excel</h3>
      </div>

      <p className="mb-3 text-sm text-ink/80">
        Tìm thấy <strong>{validCount}</strong> câu hỏi hợp lệ
        {errorCount > 0 && (
          <span className="text-status-danger">
            {' '}— <strong>{errorCount}</strong> dòng có lỗi
          </span>
        )}
      </p>

      <div className="max-h-72 space-y-2 overflow-y-auto">
        {result.rows.map((r) => (
          <div
            key={r.row}
            className={cn(
              'rounded-xl border px-3 py-2 text-sm',
              r.errors.length > 0 ? 'border-status-danger-bg bg-status-danger-bg/30' : 'border-border-warm bg-kem',
            )}
          >
            <div className="flex items-center gap-2">
              <span className="shrink-0 font-mono text-xs text-muted-warm">Dòng {r.row}</span>
              {r.question && (
                <span className="rounded bg-primary-soft px-1.5 py-0.5 text-xs font-medium text-ink">
                  {QUESTION_KIND_LABELS[r.question.kind]}
                </span>
              )}
              {r.question && (
                <span className="truncate text-ink/80">{r.question.content.slice(0, 80)}</span>
              )}
            </div>
            {r.errors.length > 0 && (
              <ul className="mt-1 space-y-0.5">
                {r.errors.map((err, i) => (
                  <li key={i} className="text-xs text-status-danger">
                    {err}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      {result.rows.length === 0 && (
        <Alert>File trống hoặc không đọc được. Kiểm tra lại file Excel.</Alert>
      )}

      <div className="mt-4 flex items-center gap-3">
        <Button
          type="button"
          variant="primary"
          disabled={validCount === 0}
          onClick={onConfirm}
        >
          Thêm {validCount} câu
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Huỷ
        </Button>
        {errorCount > 0 && validCount > 0 && (
          <p className="text-xs text-muted-warm">Các dòng lỗi sẽ bị bỏ qua</p>
        )}
      </div>
    </div>
  )
}

function QuestionCard({
  index,
  total,
  teacherId,
  onMoveUp,
  onMoveDown,
  onRemove,
}: {
  index: number
  total: number
  teacherId: string
  onMoveUp: () => void
  onMoveDown: () => void
  onRemove: () => void
}) {
  const {
    control,
    register,
    setValue,
    getValues,
    formState: { errors, isSubmitted },
  } = useFormContext<QuestionsFormShape>()
  const { fields, append, remove } = useFieldArray({ control, name: `questions.${index}.choices` })
  const multiple = useWatch({ control, name: `questions.${index}.multiple_correct` })
  const choices = useWatch({ control, name: `questions.${index}.choices` }) ?? []
  const [uploading, setUploading] = useState(false)
  const [preview, setPreview] = useState(false)
  const imgRef = useRef<HTMLInputElement>(null)
  const contentValue = useWatch({ control, name: `questions.${index}.content` }) ?? ''

  const qErrors = errors.questions?.[index]
  const choicesError =
    (qErrors?.choices as (FieldError & { root?: FieldError }) | undefined)?.message ??
    (qErrors?.choices as { root?: FieldError } | undefined)?.root?.message

  const opts = { shouldValidate: isSubmitted, shouldDirty: true }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      alert('Ảnh vượt quá 5 MB.')
      return
    }
    setUploading(true)
    try {
      const url = await uploadQuestionImage(teacherId, file)
      const current = getValues(`questions.${index}.content`)
      setValue(`questions.${index}.content`, current + `\n![](${url})`, opts)
    } catch {
      alert('Không tải ảnh lên được. Thử lại nhé.')
    } finally {
      setUploading(false)
      if (imgRef.current) imgRef.current.value = ''
    }
  }

  const setCorrect = (ci: number, checked: boolean) => {
    if (multiple) {
      setValue(`questions.${index}.choices.${ci}.is_correct`, checked, opts)
    } else {
      getValues(`questions.${index}.choices`).forEach((_, j) =>
        setValue(`questions.${index}.choices.${j}.is_correct`, j === ci, opts),
      )
    }
  }

  const toggleMultiple = (value: boolean) => {
    setValue(`questions.${index}.multiple_correct`, value, opts)
    if (!value) {
      // Chuyển về 1 đáp án đúng: giữ đáp án đúng đầu tiên
      const list = getValues(`questions.${index}.choices`)
      const first = list.findIndex((c) => c.is_correct)
      list.forEach((_, j) => setValue(`questions.${index}.choices.${j}.is_correct`, j === first, opts))
    }
  }

  const removeChoice = (ci: number) => {
    const wasCorrect = getValues(`questions.${index}.choices.${ci}.is_correct`)
    remove(ci)
    if (wasCorrect && !multiple) setValue(`questions.${index}.choices.0.is_correct`, true, opts)
  }

  const qid = `q-${index}`

  return (
    <div
      className={cn(
        'rounded-2xl border bg-white p-4 shadow-sm',
        qErrors ? 'border-status-danger-bg' : 'border-border-warm',
      )}
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="mr-auto font-semibold text-ink">Câu {index + 1}</h3>
        <div className="flex items-center gap-1">
          <IconButton label={`Chuyển câu ${index + 1} lên`} onClick={onMoveUp} disabled={index === 0} path="M12 19V5M5 12l7-7 7 7" />
          <IconButton label={`Chuyển câu ${index + 1} xuống`} onClick={onMoveDown} disabled={index === total - 1} path="M12 5v14M5 12l7 7 7-7" />
          <IconButton label={`Xoá câu ${index + 1}`} onClick={onRemove} disabled={total === 1} path="M6 7h12M9 7V5h6v2M8 7l1 12h6l1-12" danger />
        </div>
      </div>

      <label htmlFor={`${qid}-content`} className="sr-only">
        Nội dung câu {index + 1}
      </label>
      {preview ? (
        <div className="min-h-[4rem] rounded-2xl border border-border-warm bg-kem p-3 text-sm text-ink">
          {contentValue ? <MathContent>{contentValue}</MathContent> : <span className="text-muted-warm">Chưa có nội dung</span>}
        </div>
      ) : (
        <Textarea
          id={`${qid}-content`}
          rows={2}
          placeholder="Nội dung câu hỏi (hỗ trợ Markdown + LaTeX, ví dụ: $x^2$)"
          aria-invalid={!!qErrors?.content}
          {...register(`questions.${index}.content`)}
        />
      )}
      {qErrors?.content && <p className="mt-1 text-sm text-status-danger">{qErrors.content.message}</p>}

      <div className="mt-2 flex flex-wrap items-center gap-1">
        <input ref={imgRef} type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
        <button
          type="button"
          disabled={uploading}
          onClick={() => imgRef.current?.click()}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-warm hover:bg-kem hover:text-ink disabled:opacity-50"
        >
          <ImagePlus className="size-4" strokeWidth={1.75} />
          {uploading ? 'Đang tải ảnh…' : 'Thêm ảnh'}
        </button>
        <button
          type="button"
          onClick={() => setPreview((p) => !p)}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-warm hover:bg-kem hover:text-ink"
        >
          {preview ? <EyeOff className="size-4" strokeWidth={1.75} /> : <Eye className="size-4" strokeWidth={1.75} />}
          {preview ? 'Sửa' : 'Xem trước'}
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
        <div className="flex items-center gap-2">
          <label htmlFor={`${qid}-points`} className="text-sm text-ink/80">
            Điểm
          </label>
          <Input
            id={`${qid}-points`}
            inputMode="decimal"
            className="w-20"
            aria-invalid={!!qErrors?.points}
            {...register(`questions.${index}.points`)}
          />
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink/80">
          <input
            type="checkbox"
            className="size-4 accent-coral"
            checked={!!multiple}
            onChange={(e) => toggleMultiple(e.target.checked)}
          />
          Nhiều đáp án đúng
        </label>
      </div>
      {qErrors?.points && <p className="mt-1 text-sm text-status-danger">{qErrors.points.message}</p>}

      <fieldset className="mt-3">
        <legend className="mb-2 text-sm text-muted-warm">
          Đáp án — {multiple ? 'tick tất cả đáp án đúng' : 'chọn 1 đáp án đúng'}
        </legend>
        <ul className="space-y-2">
          {fields.map((field, ci) => {
            const correct = choices[ci]?.is_correct ?? false
            const cErr = qErrors?.choices?.[ci]?.content
            return (
              <li key={field.id}>
                <div className="flex items-center gap-2">
                  <label
                    className={cn(
                      'flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border text-sm font-semibold',
                      'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-coral-dark',
                      correct ? 'border-status-success bg-status-success text-white' : 'border-border-warm bg-white text-muted-warm hover:bg-kem',
                    )}
                    title={correct ? 'Đáp án đúng' : 'Đánh dấu là đáp án đúng'}
                  >
                    <input
                      type={multiple ? 'checkbox' : 'radio'}
                      name={`${qid}-correct`}
                      className="sr-only"
                      checked={correct}
                      onChange={(e) => setCorrect(ci, e.target.checked)}
                      aria-label={`Đáp án ${LETTERS[ci]} là đáp án đúng`}
                    />
                    {correct ? '✓' : LETTERS[ci]}
                  </label>
                  <label htmlFor={`${qid}-c${ci}`} className="sr-only">
                    Nội dung đáp án {LETTERS[ci]}
                  </label>
                  <Input
                    id={`${qid}-c${ci}`}
                    placeholder={`Đáp án ${LETTERS[ci]}`}
                    aria-invalid={!!cErr}
                    {...register(`questions.${index}.choices.${ci}.content`)}
                  />
                  <IconButton
                    label={`Xoá đáp án ${LETTERS[ci]}`}
                    onClick={() => removeChoice(ci)}
                    disabled={fields.length <= 2}
                    path="M6 6l12 12M18 6L6 18"
                  />
                </div>
                {cErr && <p className="mt-1 ml-13 text-sm text-status-danger">{cErr.message}</p>}
              </li>
            )
          })}
        </ul>
        {choicesError && (
          <p className="mt-2 text-sm text-status-danger" role="alert">
            {choicesError}
          </p>
        )}
        {fields.length < 10 && (
          <Button
            type="button"
            variant="ghost"
            className="mt-2 min-h-9 px-2 text-coral-dark"
            onClick={() => append({ content: '', is_correct: false })}
          >
            + Thêm đáp án
          </Button>
        )}
      </fieldset>
    </div>
  )
}

function IconButton({
  label,
  onClick,
  disabled,
  path,
  danger,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  path: string
  danger?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-30',
        danger ? 'text-status-danger hover:bg-status-danger-bg/30' : 'text-muted-warm hover:bg-secondary hover:text-ink',
      )}
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={path} />
      </svg>
    </button>
  )
}
