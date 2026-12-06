import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router'
import { BookOpen, ChevronDown, ChevronRight, FileText, Search } from 'lucide-react'
import { useAsyncData } from '../../hooks/useAsyncData'
import { getClass } from '../../lib/api/classes'
import { listClassLessons, getLessonFileSignedUrl, type LessonWithFiles } from '../../lib/api/lessons'
import { KhoiDauTrang } from '../../components/KhoiDauTrang'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { Input } from '../../components/ui'
import { cn } from '../../lib/cn'
import { normalizeSearch } from '../../lib/text'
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
}

function fileColor(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  return FILE_ICON_COLORS[ext] ?? 'text-muted-warm'
}

export default function StudentClassLessons() {
  const { classId = '' } = useParams()
  const classLoader = useCallback(() => getClass(classId), [classId])
  const lessonsLoader = useCallback(() => listClassLessons(classId), [classId])
  const { data: cls } = useAsyncData(classLoader)
  const { data: lessons, error, loading, reload } = useAsyncData(lessonsLoader)
  const [query, setQuery] = useState('')

  const filtered = lessons?.filter((l) => {
    if (!query) return true
    const q = normalizeSearch(query)
    return (
      normalizeSearch(l.title).includes(q) ||
      normalizeSearch(l.topic).includes(q) ||
      normalizeSearch(l.description ?? '').includes(q)
    )
  })

  const grouped = filtered ? groupByTopic(filtered) : null

  return (
    <>
      <nav aria-label="Đường dẫn" className="mb-3 text-sm">
        <Link to="/student/classes" className="text-muted-warm hover:text-ink hover:underline">
          ← Lớp của em
        </Link>
      </nav>

      <KhoiDauTrang
        handwriting="Bài giảng"
        title={cls?.name ?? 'Đang tải…'}
        summary={
          lessons
            ? `${lessons.length} bài giảng · ${[...new Set(lessons.map((l) => l.topic).filter(Boolean))].length} chương`
            : undefined
        }
      />

      {/* Search */}
      {lessons && lessons.length > 0 && (
        <div className="relative mt-6 max-w-md">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-warm" />
          <Input
            type="search"
            placeholder="Tìm bài giảng…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-10"
          />
        </div>
      )}

      <div className="mt-6">
        {loading && !lessons ? (
          <LoadingBlock label="Đang tải bài giảng…">
            <div className="space-y-3">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}
            </div>
          </LoadingBlock>
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : lessons && lessons.length === 0 ? (
          <EmptyState title="Cô chưa đăng bài học nào">
            Tài liệu lí thuyết sẽ được đăng ở đây.
          </EmptyState>
        ) : filtered && filtered.length === 0 ? (
          <EmptyState title={`Không thấy bài nào khớp "${query}"`}>
            Thử từ khoá ngắn hơn, hoặc xoá bộ lọc.
          </EmptyState>
        ) : grouped ? (
          <div className="space-y-6">
            {[...grouped.entries()].map(([chapter, items]) => (
              <StudentChapterGroup key={chapter} chapter={chapter} lessons={items} />
            ))}
          </div>
        ) : null}
      </div>
    </>
  )
}

function StudentChapterGroup({ chapter, lessons }: { chapter: string; lessons: LessonWithFiles[] }) {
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
            <StudentLessonCard key={l.id} lesson={l} />
          ))}
        </div>
      )}
    </section>
  )
}

function StudentLessonCard({ lesson }: { lesson: LessonWithFiles }) {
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

  return (
    <div className="rounded-[2rem] bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
      <div className="flex items-start gap-3">
        <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-peach/50">
          <BookOpen className="size-5 text-ink/60" />
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="text-base font-bold text-ink">{lesson.title}</h4>
          {lesson.description && (
            <p className="mt-1 text-sm text-muted-warm">{lesson.description}</p>
          )}
        </div>
      </div>

      {lesson.files.length > 0 && (
        <div className="mt-3 space-y-1.5 pl-15">
          {lesson.files.map((f) => (
            <button
              key={f.id}
              onClick={() => handleFileClick(f)}
              className="flex w-full items-center gap-2 rounded-xl bg-secondary/50 px-3 py-2.5 text-left transition-colors hover:bg-secondary"
            >
              <FileText className={cn('size-4 shrink-0', fileColor(f.file_name))} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                {f.file_name}
              </span>
              <span className="shrink-0 text-xs text-muted-warm">{f.size_bytes != null ? formatSize(f.size_bytes) : ''}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
