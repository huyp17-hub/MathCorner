import { Suspense, useCallback, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router'
import { ClassFormDialog } from '../../components/classes/ClassFormDialog'
import { ConfirmDialog } from '../../components/Modal'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { Alert, Button, SectionSpinner } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import type { ClassContext } from '../../hooks/useClassContext'
import { deleteClass, getClass, updateClass, type ClassInput } from '../../lib/api/classes'
import { cn } from '../../lib/cn'
import type { ClassRow } from '../../lib/types'

export default function ClassLayout() {
  const { classId = '' } = useParams()
  const loader = useCallback(() => getClass(classId), [classId])
  const { data: cls, error, loading, reload, setData } = useAsyncData(loader)

  if (loading && cls === undefined) {
    return (
      <LoadingBlock label="Đang tải lớp…">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="mt-6 h-10 w-64" />
        <Skeleton className="mt-6 h-64" />
      </LoadingBlock>
    )
  }
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!cls) {
    return (
      <EmptyState
        title="Không tìm thấy lớp"
        action={
          <Link to="/teacher/classes" className="text-sm font-medium text-coral-dark hover:underline">
            Về danh sách lớp
          </Link>
        }
      >
        Lớp không tồn tại, đã bị xoá hoặc bạn không có quyền xem.
      </EmptyState>
    )
  }
  return <ClassShell cls={cls} setCls={(c) => setData(c)} />
}

function ClassShell({ cls, setCls }: ClassContext & { cls: ClassRow }) {
  const navigate = useNavigate()
  const location = useLocation()
  const justCreated = (location.state as { justCreated?: boolean } | null)?.justCreated
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const handleUpdate = async (input: ClassInput) => {
    setCls(await updateClass(cls.id, input))
    setEditing(false)
  }

  const tabClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      '-mb-px inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-medium',
      isActive
        ? 'border-coral text-coral-dark'
        : 'border-transparent text-muted-warm hover:border-border-warm hover:text-ink',
    )

  return (
    <>
      <nav aria-label="Đường dẫn" className="mb-3 text-sm">
        <Link to="/teacher/classes" className="text-muted-warm hover:text-ink hover:underline">
          ← Lớp học
        </Link>
      </nav>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold [overflow-wrap:anywhere] text-ink sm:text-2xl">{cls.name}</h1>
          <p className="mt-1 text-sm text-muted-warm">
            {[cls.subject, cls.school_year].filter(Boolean).join(' · ') || 'Chưa có môn / năm học'}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Sửa lớp
          </Button>
          <Button variant="ghost" className="text-status-danger hover:bg-status-danger-bg/30" onClick={() => setDeleting(true)}>
            Xoá lớp
          </Button>
        </div>
      </div>

      {justCreated && (
        <div className="mb-4">
          <Alert kind="success">Đã tạo lớp. Gửi mã lớp cho học sinh hoặc thêm học sinh bên dưới.</Alert>
        </div>
      )}

      <nav aria-label="Mục của lớp" className="no-scrollbar mb-6 flex gap-2 overflow-x-auto border-b border-border-warm">
        <NavLink to={`/teacher/classes/${cls.id}`} end className={tabClass}>
          Học sinh
        </NavLink>
        <NavLink to={`/teacher/classes/${cls.id}/assignments`} className={tabClass}>
          Bài tập
        </NavLink>
        <NavLink to={`/teacher/classes/${cls.id}/attendance`} className={tabClass}>
          Điểm danh
        </NavLink>
        <NavLink to={`/teacher/classes/${cls.id}/lessons`} className={tabClass}>
          Bài giảng
        </NavLink>
        <NavLink to={`/teacher/classes/${cls.id}/chat`} className={tabClass}>
          Nhắn tin
        </NavLink>
      </nav>

      <Suspense fallback={<SectionSpinner />}>
        <Outlet context={{ cls, setCls } satisfies ClassContext} />
      </Suspense>

      <ClassFormDialog open={editing} onClose={() => setEditing(false)} initial={cls} onSubmit={handleUpdate} />

      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        title={`Xoá lớp "${cls.name}"?`}
        confirmLabel="Xoá lớp"
        danger
        onConfirm={async () => {
          await deleteClass(cls.id)
          navigate('/teacher/classes', { replace: true })
        }}
      >
        <p>Lớp sẽ bị ẩn với bạn, học sinh và phụ huynh. Mã lớp không dùng được nữa.</p>
        <p>Bài nộp, điểm và điểm danh của học sinh vẫn được lưu giữ, không bị xoá.</p>
      </ConfirmDialog>
    </>
  )
}
