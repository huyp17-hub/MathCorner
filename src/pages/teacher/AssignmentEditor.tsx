import { zodResolver } from '@hookform/resolvers/zod'
import { FileText, Trash2, Upload } from 'lucide-react'
import { useCallback, useId, useRef, useState } from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'
import { QuestionEditor } from '../../components/assignments/QuestionEditor'
import { ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { Alert, Button, Field, Input, Textarea } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useClassContext } from '../../hooks/useClassContext'
import {
  countSubmissions,
  createAssignment,
  deleteAssignmentFile,
  getAssignment,
  getQuizQuestions,
  listAssignmentFiles,
  saveQuiz,
  updateAssignment,
  uploadAssignmentFile,
  type AssignmentView,
  type TeacherQuestion,
} from '../../lib/api/assignments'
import type { AssignmentFile } from '../../lib/types'
import {
  assignmentFormSchema,
  assignmentToForm,
  emptyQuestion,
  formToAssignmentInput,
  formToQuestionDrafts,
  newAssignmentDefaults,
  type AssignmentFormValues,
} from '../../lib/assignmentForm'
import { SHOW_ANSWERS_LABELS, formatScore } from '../../lib/assignments'
import { cn } from '../../lib/cn'
import { toFriendlyError } from '../../lib/errors'

interface EditorData {
  assignment: AssignmentView | null
  questions: TeacherQuestion[]
  submissionCount: number
  files: AssignmentFile[]
}

export default function AssignmentEditor() {
  const { cls } = useClassContext()
  const { assignmentId } = useParams()
  const loader = useCallback(async (): Promise<EditorData> => {
    if (!assignmentId) return { assignment: null, questions: [], submissionCount: 0, files: [] }
    const [assignment, questions, submissionCount, files] = await Promise.all([
      getAssignment(assignmentId),
      getQuizQuestions(assignmentId),
      countSubmissions(assignmentId),
      listAssignmentFiles(assignmentId),
    ])
    return { assignment, questions, submissionCount, files }
  }, [assignmentId])
  const { data, error, loading, reload } = useAsyncData(loader)

  if (loading && !data) {
    return (
      <LoadingBlock label="Đang tải bài tập…">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-4 h-72" />
      </LoadingBlock>
    )
  }
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (assignmentId && (!data?.assignment || data.assignment.class_id !== cls.id)) {
    return <ErrorState message="Không tìm thấy bài tập hoặc bài đã bị xoá." />
  }
  return <EditorForm key={assignmentId ?? 'new'} classId={cls.id} teacherId={cls.teacher_id} data={data!} />
}

function EditorForm({ classId, teacherId, data }: { classId: string; teacherId: string; data: EditorData }) {
  const navigate = useNavigate()
  const id = useId()
  const existing = data.assignment
  const locked = data.submissionCount > 0
  const [serverError, setServerError] = useState<string | null>(null)
  // Khi tạo mới mà bước lưu câu hỏi lỗi: lần bấm sau sẽ cập nhật bài đã tạo thay vì tạo trùng
  const [createdId, setCreatedId] = useState<string | null>(null)
  const [files, setFiles] = useState<AssignmentFile[]>(data.files)
  const [uploading, setUploading] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const methods = useForm<AssignmentFormValues>({
    resolver: zodResolver(assignmentFormSchema),
    defaultValues: existing
      ? assignmentToForm(existing, locked ? [] : data.questions)
      : newAssignmentDefaults(),
  })
  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    control,
    formState: { errors, isSubmitting },
  } = methods
  const type = useWatch({ control, name: 'type' })
  const isQuiz = type === 'quiz'
  const backTo = existing ? `/teacher/classes/${classId}/assignments/${existing.id}` : `/teacher/classes/${classId}/assignments`

  const changeType = (next: 'quiz' | 'essay') => {
    if (next === type) return
    const qs = getValues('questions')
    if (next === 'essay' && qs.some((q) => q.content.trim())) {
      if (!window.confirm('Chuyển sang tự luận sẽ bỏ các câu hỏi trắc nghiệm đã soạn. Tiếp tục?')) return
    }
    setValue('type', next)
    setValue('questions', next === 'quiz' ? [emptyQuestion()] : [])
    if (next === 'quiz' && !getValues('time_limit')) setValue('time_limit', '15')
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files
    if (!fileList?.length) return
    const targetId = existing?.id ?? createdId
    if (!targetId) {
      setFileError('Vui lòng lưu bài tập trước khi đính kèm file.')
      return
    }
    setUploading(true)
    setFileError(null)
    try {
      for (const file of Array.from(fileList)) {
        if (file.size > 10 * 1024 * 1024) {
          setFileError(`"${file.name}" vượt quá 10 MB.`)
          continue
        }
        const uploaded = await uploadAssignmentFile(classId, targetId, file)
        setFiles((prev) => [...prev, uploaded])
      }
    } catch {
      setFileError('Không tải lên được file. Thử lại nhé.')
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleFileDelete = async (f: AssignmentFile) => {
    if (!window.confirm(`Xoá file "${f.file_name}"?`)) return
    try {
      await deleteAssignmentFile(f.id, f.storage_path)
      setFiles((prev) => prev.filter((x) => x.id !== f.id))
    } catch {
      setFileError('Không xoá được file.')
    }
  }

  const onSubmit = async (values: AssignmentFormValues) => {
    setServerError(null)
    if (values.type === 'quiz' && !locked && values.questions.length === 0) {
      setServerError('Đề trắc nghiệm cần ít nhất 1 câu hỏi.')
      return
    }
    try {
      const input = formToAssignmentInput(values)
      const targetId = existing?.id ?? createdId
      const saved = targetId ? await updateAssignment(targetId, input) : await createAssignment(classId, input)
      setCreatedId(saved.id)
      if (values.type === 'quiz' && !locked) {
        await saveQuiz(saved.id, formToQuestionDrafts(values))
      }
      navigate(`/teacher/classes/${classId}/assignments/${saved.id}`, { replace: !!existing })
    } catch (e) {
      console.error(e)
      setServerError(toFriendlyError(e))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const onInvalid = () => {
    // Đưa người dùng tới lỗi đầu tiên
    setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0)
  }

  const segClass = (active: boolean, disabled: boolean) =>
    cn(
      'min-h-11 flex-1 rounded-lg border px-4 text-sm font-medium',
      active ? 'border-coral bg-coral-mist text-coral-dark ring-1 ring-coral' : 'border-border-warm bg-white text-ink/80',
      disabled ? 'cursor-not-allowed opacity-60' : !active && 'hover:bg-kem',
    )

  return (
    <FormProvider {...methods}>
      <form onSubmit={handleSubmit(onSubmit, onInvalid)} noValidate className="space-y-6 pb-24">
        <div>
          <Link to={backTo} className="text-sm text-muted-warm hover:text-ink hover:underline">
            ← Quay lại
          </Link>
          <h2 className="mt-1 text-lg font-bold text-ink sm:text-xl">
            {existing ? 'Sửa bài tập' : 'Tạo bài tập'}
          </h2>
        </div>

        {serverError && <Alert>{serverError}</Alert>}

        <section aria-labelledby={`${id}-general`} className="space-y-4 rounded-[2rem] border border-border-warm bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
          <h3 id={`${id}-general`} className="font-semibold text-ink">
            Thông tin chung
          </h3>

          <fieldset>
            <legend className="mb-1 block text-sm font-medium text-ink/80">Loại bài</legend>
            <div className="flex gap-2">
              {(['quiz', 'essay'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={type === t}
                  disabled={!!existing}
                  onClick={() => changeType(t)}
                  className={segClass(type === t, !!existing)}
                >
                  {t === 'quiz' ? 'Trắc nghiệm (tự chấm)' : 'Tự luận / nộp file'}
                </button>
              ))}
            </div>
            {existing && <p className="mt-1 text-xs text-muted-warm">Không đổi được loại bài sau khi đã tạo.</p>}
          </fieldset>

          <Field label="Tiêu đề" htmlFor={`${id}-title`} error={errors.title?.message}>
            <Input id={`${id}-title`} autoComplete="off" aria-invalid={!!errors.title} {...register('title')} />
          </Field>
          <Field label="Mô tả / hướng dẫn (không bắt buộc)" htmlFor={`${id}-desc`} error={errors.description?.message}>
            <Textarea id={`${id}-desc`} rows={3} aria-invalid={!!errors.description} {...register('description')} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Mở từ" htmlFor={`${id}-open`} error={errors.open_at?.message}>
              <Input id={`${id}-open`} type="datetime-local" aria-invalid={!!errors.open_at} {...register('open_at')} />
            </Field>
            <Field label="Hạn nộp" htmlFor={`${id}-due`} error={errors.due_at?.message}>
              <Input id={`${id}-due`} type="datetime-local" aria-invalid={!!errors.due_at} {...register('due_at')} />
            </Field>
          </div>
          <p className="-mt-2 text-xs text-muted-warm">Giờ Việt Nam. Học sinh chỉ thấy bài từ thời gian mở.</p>

          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink/80">
            <input type="checkbox" className="size-4 accent-coral" {...register('allow_late')} />
            Cho phép nộp muộn sau hạn (bài nộp sẽ được đánh dấu "Nộp muộn")
          </label>

          {!isQuiz && (
            <Field label="Điểm tối đa" htmlFor={`${id}-max`} error={errors.max_score?.message}>
              <Input id={`${id}-max`} inputMode="decimal" className="w-28" aria-invalid={!!errors.max_score} {...register('max_score')} />
            </Field>
          )}
        </section>

        {/* File đính kèm */}
        <section aria-labelledby={`${id}-files`} className="space-y-4 rounded-[2rem] border border-border-warm bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
          <h3 id={`${id}-files`} className="font-semibold text-ink">
            File đính kèm
          </h3>
          <p className="text-sm text-muted-warm">
            Đính kèm đề bài, hướng dẫn hoặc tài liệu tham khảo (PDF, ảnh, Word, Excel… tối đa 10 MB/file).
          </p>

          {fileError && <Alert>{fileError}</Alert>}

          {files.length > 0 && (
            <ul className="space-y-2">
              {files.map((f) => (
                <li key={f.id} className="flex items-center gap-3 rounded-xl border border-border-warm bg-kem px-3.5 py-2.5">
                  <FileText className="size-5 shrink-0 text-muted-warm" strokeWidth={1.75} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{f.file_name}</p>
                    <p className="text-xs text-muted-warm">{f.size < 1048576 ? `${(f.size / 1024).toFixed(0)} KB` : `${(f.size / 1048576).toFixed(1)} MB`}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleFileDelete(f)}
                    className="shrink-0 rounded-lg p-1.5 text-muted-warm hover:bg-status-danger-bg hover:text-status-danger"
                    title="Xoá file"
                  >
                    <Trash2 className="size-4" strokeWidth={1.75} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {(existing || createdId) ? (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt"
                onChange={handleFileUpload}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-warm bg-white px-4 text-sm font-medium text-ink hover:bg-kem disabled:opacity-50"
              >
                <Upload className="size-4" strokeWidth={1.75} />
                {uploading ? 'Đang tải lên…' : 'Chọn file'}
              </button>
            </div>
          ) : (
            <p className="text-sm text-muted-warm">
              Lưu bài tập trước, sau đó quay lại sửa để đính kèm file.
            </p>
          )}
        </section>

        {isQuiz && (
          <section aria-labelledby={`${id}-quiz`} className="space-y-4 rounded-[2rem] border border-border-warm bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
            <h3 id={`${id}-quiz`} className="font-semibold text-ink">
              Cài đặt trắc nghiệm
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Thời gian làm bài (phút)"
                htmlFor={`${id}-limit`}
                error={errors.time_limit?.message}
                hint="Để trống nếu không giới hạn."
              >
                <Input id={`${id}-limit`} inputMode="numeric" aria-invalid={!!errors.time_limit} {...register('time_limit')} />
              </Field>
              <Field label="Số lần làm tối đa" htmlFor={`${id}-attempts`} error={errors.max_attempts?.message} hint="Điểm của bài là điểm cao nhất.">
                <Input id={`${id}-attempts`} inputMode="numeric" aria-invalid={!!errors.max_attempts} {...register('max_attempts')} />
              </Field>
            </div>
            <Field label="Hiện đáp án cho học sinh" htmlFor={`${id}-show`}>
              <select
                id={`${id}-show`}
                className="block min-h-11 w-full rounded-2xl border border-border-warm bg-white px-3 text-base sm:text-sm"
                {...register('show_answers')}
              >
                {(Object.keys(SHOW_ANSWERS_LABELS) as Array<keyof typeof SHOW_ANSWERS_LABELS>).map((k) => (
                  <option key={k} value={k}>
                    {SHOW_ANSWERS_LABELS[k]}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink/80">
              <input type="checkbox" className="size-4 accent-coral" {...register('shuffle')} />
              Xáo trộn thứ tự câu hỏi và đáp án (mỗi học sinh một thứ tự khác)
            </label>
          </section>
        )}

        {isQuiz &&
          (locked ? (
            <LockedQuestions questions={data.questions} submissionCount={data.submissionCount} />
          ) : (
            <QuestionEditor teacherId={teacherId} />
          ))}

        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border-warm bg-[rgba(253,252,248,.95)] backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-end gap-2 px-4 py-3">
            <Link
              to={backTo}
              className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium text-ink/80 hover:bg-secondary"
            >
              Huỷ
            </Link>
            <Button type="submit" loading={isSubmitting} className="px-6">
              {existing ? 'Lưu thay đổi' : 'Tạo bài tập'}
            </Button>
          </div>
        </div>
      </form>
    </FormProvider>
  )
}

function LockedQuestions({ questions, submissionCount }: { questions: TeacherQuestion[]; submissionCount: number }) {
  const total = questions.reduce((s, q) => s + Number(q.points), 0)
  return (
    <section aria-labelledby="locked-q" className="space-y-3">
      <h2 id="locked-q" className="text-lg font-bold text-ink">
        Câu hỏi ({questions.length}) · {formatScore(total)} điểm
      </h2>
      <Alert kind="info">
        Đã có {submissionCount} lượt làm bài nên không thể sửa câu hỏi (để điểm của học sinh không bị sai lệch). Bạn vẫn sửa
        được tiêu đề, thời gian và cài đặt. Nếu đề sai, hãy tạo bài mới.
      </Alert>
      <ol className="space-y-3">
        {questions.map((q, i) => (
          <li key={q.id} className="rounded-[2rem] border border-border-warm bg-white p-4">
            <p className="font-medium whitespace-pre-wrap">
              Câu {i + 1} ({formatScore(q.points)} điểm{q.multiple_correct ? ', nhiều đáp án' : ''}): {q.content}
            </p>
            <ul className="mt-2 space-y-1 text-sm">
              {q.choices.map((c) => (
                <li key={c.id} className={cn(c.is_correct ? 'font-medium text-status-success' : 'text-ink/80')}>
                  {c.is_correct ? '✓ ' : '• '}
                  {c.content}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  )
}
