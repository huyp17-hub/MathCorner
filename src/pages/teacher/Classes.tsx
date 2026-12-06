import { useCallback, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ClassFormDialog } from '../../components/classes/ClassFormDialog'
import { KhoiDauTrang } from '../../components/KhoiDauTrang'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { Button } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { createClass, listTeacherClasses, type ClassInput } from '../../lib/api/classes'

export default function TeacherClasses() {
  const navigate = useNavigate()
  const loader = useCallback(() => listTeacherClasses(), [])
  const { data: classes, error, loading, reload } = useAsyncData(loader)
  const [creating, setCreating] = useState(false)

  const handleCreate = async (input: ClassInput) => {
    const created = await createClass(input)
    setCreating(false)
    navigate(`/teacher/classes/${created.id}`, { state: { justCreated: true } })
  }

  const summary = classes
    ? `${classes.length} lớp · ${classes.reduce((s, c) => s + (c.student_count ?? 0), 0)} học sinh`
    : undefined

  return (
    <>
      <KhoiDauTrang
        handwriting="Các lớp của bạn"
        title="Lớp học"
        summary={summary}
        actions={
          <Button onClick={() => setCreating(true)}>+ Tạo lớp</Button>
        }
      />

      <div className="mt-8">
        {loading && !classes ? (
          <LoadingBlock label="Đang tải danh sách lớp…">
            <div className="grid gap-4 sm:grid-cols-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-36" />
              ))}
            </div>
          </LoadingBlock>
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : classes && classes.length === 0 ? (
          <EmptyState
            title="Tạo lớp đầu tiên của bạn"
            action={<Button onClick={() => setCreating(true)}>+ Tạo lớp</Button>}
          >
            Tạo lớp để nhận mã tham gia, thêm học sinh, giao bài và điểm danh.
          </EmptyState>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {classes?.map((c) => (
              <li key={c.id}>
                <Link
                  to={`/teacher/classes/${c.id}`}
                  className="group block h-full rounded-[2rem] bg-white p-6 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)] transition-all hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-12px_rgba(41,37,36,.18)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral-dark"
                >
                  <div className="mb-3 h-1.5 w-12 rounded-full bg-sage" />
                  <p className="text-lg font-bold [overflow-wrap:anywhere] text-ink">{c.name}</p>
                  <p className="mt-0.5 text-sm text-muted-warm">
                    {[c.subject, c.school_year].filter(Boolean).join(' · ') || 'Chưa có môn / năm học'}
                  </p>
                  <div className="mt-4 flex items-center justify-between text-sm">
                    <span className="text-ink">
                      <strong className="font-semibold">{c.student_count}</strong> học sinh
                    </span>
                    <span className="rounded-full bg-secondary px-3 py-1 font-mono text-xs tracking-widest text-muted-warm">
                      <span className="sr-only">Mã lớp </span>
                      {c.join_code}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
            {/* Ghost card to create new class */}
            <li>
              <button
                onClick={() => setCreating(true)}
                className="flex h-full w-full flex-col items-center justify-center rounded-[2rem] border-2 border-dashed border-border-soft p-6 text-muted-warm transition-colors hover:border-coral hover:text-ink"
              >
                <span className="text-3xl leading-none">+</span>
                <span className="mt-2 text-sm font-medium">Tạo lớp mới</span>
              </button>
            </li>
          </ul>
        )}
      </div>

      <ClassFormDialog open={creating} onClose={() => setCreating(false)} onSubmit={handleCreate} />
    </>
  )
}
