import { useCallback, useRef, useState } from 'react'
import { BookOpen, ChevronDown, ChevronRight, Eye, EyeOff, FileText, Plus, Trash2, Upload } from 'lucide-react'
import { useClassContext } from '../../hooks/useClassContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import {
  createLesson,
  deleteLesson,
  deleteLessonFile,
  getLessonFileSignedUrl,
  listClassLessons,
  togglePublish,
  updateLesson,
  uploadLessonFile,
  type LessonInput,
  type LessonWithFiles,
} from '../../lib/api/lessons'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { Alert, Button, Input } from '../../components/ui'
import { ConfirmDialog, Modal } from '../../components/Modal'
import { cn } from '../../lib/cn'
import { toFriendlyError } from '../../lib/errors'
import type { LessonFile } from '../../lib/types'

function groupByTopic(lessons: LessonWithFiles[]): Map<string, LessonWithFiles[]> {
  const map = new Map<string, LessonWithFiles[]>()
  for (const l of lessons) {
    const ch = l.topic || 'Chưa phân chương'
    const arr = map.get(ch) ?? []
    arr.push(l)
    map.set(ch, arr)
  }
  return map
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1048576).toFixed(1)} MB`
}

const FILE_ICON_COLORS: Record<string, string> = {
  pdf: 'text-status-danger',
  doc: 'text-status-info',
  docx: 'text-status-info',
  ppt: 'text-status-warning',
  pptx: 'text-status-warning',
  xls: 'text-status-success',
  xlsx: 'text-status-success',
}

function fileColor(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  return FILE_ICON_COLORS[ext] ?? 'text-muted-warm'
}

export default function ClassLessons() {
  const { cls } = useClassContext()
  const loader = useCallback(() => listClassLessons(cls.id), [cls.id])
  const { data: lessons, error, loading, reload, setData } = useAsyncData(loader)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<LessonWithFiles | null>(null)
  const [deleting, setDeleting] = useState<LessonWithFiles | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const grouped = lessons ? groupByTopic(lessons) : null

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold text-ink">
          Bài giảng {lessons && <span className="font-normal text-muted-warm">({lessons.length})</span>}
        </h2>
        <Button onClick={() => setCreating(true)}>
          <Plus className="mr-1 size-4" /> Thêm bài giảng
        </Button>
      </div>

      {notice && (
        <div className="mb-4">
          <Alert kind="success">{notice}</Alert>
        </div>
      )}

      {loading && !lessons ? (
        <LoadingBlock label="Đang tải bài giảng…">
          <div className="space-y-3">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}
          </div>
        </LoadingBlock>
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : lessons && lessons.length === 0 ? (
        <EmptyState
          title="Chưa có bài giảng nào"
          action={<Button onClick={() => setCreating(true)}>+ Thêm bài giảng</Button>}
        >
          Tạo bài giảng và đính kèm file PDF, slide, hình ảnh cho học sinh xem.
        </EmptyState>
      ) : grouped ? (
        <div className="space-y-6">
          {[...grouped.entries()].map(([topic, items]) => (
            <ChapterGroup
              key={topic}
              chapter={topic}
              lessons={items}
              classId={cls.id}
              onEdit={setEditing}
              onDelete={setDeleting}
              onTogglePublish={async (l) => {
                const updated = await togglePublish(l.id, !l.published)
                setData((prev) => prev?.map((x) => (x.id === l.id ? { ...x, ...updated } : x)))
                setNotice(updated.published ? `Đã đăng "${l.title}"` : `Đã ẩn "${l.title}"`)
              }}
              onFileUploaded={(lessonId, file) => {
                setData((prev) =>
                  prev?.map((x) => (x.id === lessonId ? { ...x, files: [...x.files, file] } : x)),
                )
              }}
              onFileDeleted={(lessonId, fileId) => {
                setData((prev) =>
                  prev?.map((x) =>
                    x.id === lessonId ? { ...x, files: x.files.filter((f) => f.id !== fileId) } : x,
                  ),
                )
              }}
            />
          ))}
        </div>
      ) : null}

      <LessonFormDialog
        open={creating}
        onClose={() => setCreating(false)}
        classId={cls.id}
        onSaved={(l) => {
          setData((prev) => [...(prev ?? []), { ...l, files: [] }])
          setNotice(`Đã tạo bài giảng "${l.title}"`)
          setCreating(false)
        }}
      />

      {editing && (
        <LessonFormDialog
          open
          onClose={() => setEditing(null)}
          classId={cls.id}
          initial={editing}
          onSaved={(l) => {
            setData((prev) => prev?.map((x) => (x.id === l.id ? { ...x, ...l } : x)))
            setNotice(`Đã cập nhật "${l.title}"`)
            setEditing(null)
          }}
        />
      )}

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={`Xoá bài giảng "${deleting?.title}"?`}
        confirmLabel="Xoá"
        danger
        onConfirm={async () => {
          if (!deleting) return
          await deleteLesson(deleting.id)
          setData((prev) => prev?.filter((x) => x.id !== deleting.id))
          setNotice(`Đã xoá "${deleting.title}"`)
        }}
      >
        <p>Bài giảng và tất cả file đính kèm sẽ bị xoá vĩnh viễn.</p>
      </ConfirmDialog>
    </>
  )
}

// ---------------------------------------------------------------- Chapter group

function ChapterGroup({
  chapter,
  lessons,
  classId,
  onEdit,
  onDelete,
  onTogglePublish,
  onFileUploaded,
  onFileDeleted,
}: {
  chapter: string
  lessons: LessonWithFiles[]
  classId: string
  onEdit: (l: LessonWithFiles) => void
  onDelete: (l: LessonWithFiles) => void
  onTogglePublish: (l: LessonWithFiles) => void
  onFileUploaded: (lessonId: string, file: LessonFile) => void
  onFileDeleted: (lessonId: string, fileId: string) => void
}) {
  const [open, setOpen] = useState(true)

  return (
    <section>
      <button
        onClick={() => setOpen(!open)}
        className="mb-2 flex w-full items-center gap-2 text-left"
      >
        {open ? <ChevronDown className="size-4 text-muted-warm" /> : <ChevronRight className="size-4 text-muted-warm" />}
        <h3 className="text-sm font-bold text-ink">{chapter}</h3>
        <span className="text-xs text-muted-warm">({lessons.length})</span>
      </button>

      {open && (
        <div className="space-y-3 pl-6">
          {lessons.map((l) => (
            <LessonCard
              key={l.id}
              lesson={l}
              classId={classId}
              onEdit={() => onEdit(l)}
              onDelete={() => onDelete(l)}
              onTogglePublish={() => onTogglePublish(l)}
              onFileUploaded={(f) => onFileUploaded(l.id, f)}
              onFileDeleted={(fId) => onFileDeleted(l.id, fId)}
            />
          ))}
        </div>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- Lesson card

function LessonCard({
  lesson,
  classId,
  onEdit,
  onDelete,
  onTogglePublish,
  onFileUploaded,
  onFileDeleted,
}: {
  lesson: LessonWithFiles
  classId: string
  onEdit: () => void
  onDelete: () => void
  onTogglePublish: () => void
  onFileUploaded: (f: LessonFile) => void
  onFileDeleted: (fileId: string) => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files?.length) return
    setUploading(true)
    setUploadError(null)
    try {
      for (const file of Array.from(files)) {
        const created = await uploadLessonFile(classId, lesson.id, file)
        onFileUploaded(created)
      }
    } catch (err) {
      setUploadError(toFriendlyError(err))
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const handleFileClick = async (f: LessonFile) => {
    if (f.url) {
      window.open(f.url, '_blank')
      return
    }
    if (!f.storage_path) return
    try {
      const url = await getLessonFileSignedUrl(f.storage_path)
      window.open(url, '_blank')
    } catch (err) {
      console.error(err)
    }
  }

  const handleFileDelete = async (f: LessonFile) => {
    try {
      await deleteLessonFile(f.id, f.storage_path ?? '')
      onFileDeleted(f.id)
    } catch (err) {
      console.error(err)
    }
  }

  return (
    <div className={cn(
      'rounded-[2rem] bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]',
      !lesson.published && 'opacity-70',
    )}>
      <div className="flex items-start gap-3">
        <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-sage/50">
          <BookOpen className="size-5 text-ink/60" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h4 className="text-base font-bold text-ink">{lesson.title}</h4>
            <span className={cn(
              'rounded-full px-2 py-0.5 text-xs font-medium',
              lesson.published ? 'bg-status-success-bg text-status-success' : 'bg-status-neutral-bg text-status-neutral',
            )}>
              {lesson.published ? 'Đã đăng' : 'Nháp'}
            </span>
          </div>
          {lesson.description && (
            <p className="mt-1 text-sm text-muted-warm line-clamp-2">{lesson.description}</p>
          )}
        </div>
      </div>

      {/* Files */}
      {lesson.files.length > 0 && (
        <div className="mt-3 space-y-1.5 pl-15">
          {lesson.files.map((f) => (
            <div key={f.id} className="flex items-center gap-2 rounded-xl bg-secondary/50 px-3 py-2">
              <FileText className={cn('size-4 shrink-0', fileColor(f.file_name))} />
              <button
                onClick={() => handleFileClick(f)}
                className="min-w-0 flex-1 truncate text-left text-sm font-medium text-ink hover:text-coral-dark hover:underline"
              >
                {f.file_name}
              </button>
              <span className="shrink-0 text-xs text-muted-warm">{f.size_bytes != null ? formatSize(f.size_bytes) : ''}</span>
              <button
                onClick={() => handleFileDelete(f)}
                className="shrink-0 rounded-lg p-1 text-muted-warm hover:bg-status-danger-bg hover:text-status-danger"
                title="Xoá file"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {uploadError && (
        <div className="mt-2 pl-15">
          <Alert kind="error">{uploadError}</Alert>
        </div>
      )}

      {/* Actions */}
      <div className="mt-3 flex flex-wrap items-center gap-2 pl-15">
        <input
          ref={fileInput}
          type="file"
          multiple
          className="hidden"
          accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.mp4,.mp3"
          onChange={handleUpload}
        />
        <Button
          variant="secondary"
          className="text-xs"
          onClick={() => fileInput.current?.click()}
          loading={uploading}
        >
          <Upload className="mr-1 size-3.5" /> Thêm file
        </Button>
        <Button variant="ghost" className="text-xs" onClick={onTogglePublish}>
          {lesson.published ? <><EyeOff className="mr-1 size-3.5" /> Ẩn</> : <><Eye className="mr-1 size-3.5" /> Đăng</>}
        </Button>
        <Button variant="ghost" className="text-xs" onClick={onEdit}>
          Sửa
        </Button>
        <Button variant="ghost" className="text-xs text-status-danger hover:bg-status-danger-bg/30" onClick={onDelete}>
          Xoá
        </Button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Form dialog

function LessonFormDialog({
  open,
  onClose,
  classId,
  initial,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  classId: string
  initial?: LessonWithFiles
  onSaved: (l: LessonWithFiles['id'] extends string ? any : never) => void
}) {
  const [topic, setTopic] = useState(initial?.topic ?? '')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const submit = async () => {
    if (!title.trim()) {
      setErr('Vui lòng nhập tiêu đề')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const input: LessonInput = {
        topic: topic.trim(),
        title: title.trim(),
        description: description.trim() || null,
      }
      const result = initial
        ? await updateLesson(initial.id, input)
        : await createLesson(classId, input)
      onSaved(result)
    } catch (e) {
      setErr(toFriendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? 'Sửa bài giảng' : 'Thêm bài giảng'}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose}>Huỷ</Button>
          <Button onClick={submit} loading={busy}>{initial ? 'Lưu' : 'Tạo'}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-ink">Chương</label>
          <Input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="VD: Chương 1 – Hàm số"
          />
          <p className="mt-1 text-xs text-muted-warm">Bài giảng cùng chương sẽ được nhóm lại.</p>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-ink">Tiêu đề *</label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="VD: Bài 1 – Khái niệm hàm số"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-ink">Mô tả / Ghi chú</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="w-full rounded-2xl border border-border-warm bg-white px-4 py-3 text-sm text-ink placeholder:text-muted-warm/60 focus:border-coral focus:outline-none focus:ring-2 focus:ring-coral-mist"
            placeholder="Nội dung tóm tắt, ghi chú cho bài giảng…"
          />
        </div>
        {err && <Alert kind="error">{err}</Alert>}
      </div>
    </Modal>
  )
}
