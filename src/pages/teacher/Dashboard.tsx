import { useCallback, useMemo } from 'react'
import { Link } from 'react-router'
import { BookOpen, ClipboardCheck, GraduationCap, Plus } from 'lucide-react'
import { KhoiDauTrang } from '../../components/KhoiDauTrang'
import { OSoLieu } from '../../components/OSoLieu'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { useAuth } from '../../hooks/useAuth'
import { useAsyncData } from '../../hooks/useAsyncData'
import { listTeacherClasses, type ClassWithCount } from '../../lib/api/classes'
import { supabase } from '../../lib/supabase'

interface DashboardData {
  classes: ClassWithCount[]
  assignmentCount: number
  pendingGrading: number
}

async function loadDashboard(): Promise<DashboardData> {
  const [classes, assignmentsResult, pendingResult] = await Promise.all([
    listTeacherClasses(),
    supabase.from('assignments').select('id', { count: 'exact', head: true }),
    supabase.from('submissions').select('id', { count: 'exact', head: true }).eq('status', 'submitted'),
  ])
  return {
    classes,
    assignmentCount: assignmentsResult.count ?? 0,
    pendingGrading: pendingResult.count ?? 0,
  }
}

export default function TeacherDashboard() {
  const { displayName } = useAuth()
  const loader = useCallback(() => loadDashboard(), [])
  const { data, error, loading, reload } = useAsyncData(loader)

  const totalStudents = useMemo(
    () => data?.classes.reduce((s, c) => s + c.student_count, 0) ?? 0,
    [data],
  )

  return (
    <>
      <KhoiDauTrang
        handwriting="Little Math Corner"
        title={`Xin chào, ${displayName}`}
        summary={data ? `${data.classes.length} lớp · ${totalStudents} học sinh` : 'Đang tải…'}
        actions={
          <Link
            to="/teacher/classes"
            className="inline-flex min-h-11 items-center rounded-full bg-coral px-5 text-sm font-medium text-ink hover:bg-coral/90 active:scale-[0.97] transition-all"
          >
            Quản lý lớp học
          </Link>
        }
      />

      {loading && !data ? (
        <LoadingBlock label="Đang tải…">
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        </LoadingBlock>
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : data ? (
        <div className="mt-8 space-y-8">
          {/* Stat cards */}
          <div className="grid gap-4 sm:grid-cols-3">
            <OSoLieu label="Lớp học" value={data.classes.length} sub={`${totalStudents} học sinh`} color="sage" />
            <OSoLieu label="Bài tập" value={data.assignmentCount} sub="đã giao" color="peach" />
            <OSoLieu label="Chờ chấm" value={data.pendingGrading} sub="bài nộp" color="lavender" />
          </div>

          {/* Class list */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold text-ink">Lớp học</h2>
              <Link
                to="/teacher/classes"
                className="inline-flex min-h-9 items-center gap-1 rounded-full bg-coral px-3 text-sm font-medium text-ink hover:bg-coral/90"
              >
                <Plus className="size-4" /> Tạo lớp
              </Link>
            </div>
            {data.classes.length === 0 ? (
              <EmptyState title="Chưa có lớp nào">
                Tạo lớp để bắt đầu giao bài tập, bài giảng và điểm danh.
              </EmptyState>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.classes.map((cls) => (
                  <Link
                    key={cls.id}
                    to={`/teacher/classes/${cls.id}`}
                    className="group rounded-[2rem] bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)] transition-all hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="flex items-start gap-3">
                      <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sage">
                        <GraduationCap className="size-5 text-ink/60" strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-bold text-ink group-hover:text-coral-dark transition-colors">
                          {cls.name}
                        </h3>
                        <p className="mt-0.5 text-sm text-muted-warm">
                          {[cls.subject, cls.school_year].filter(Boolean).join(' · ') || 'Chưa có môn / năm học'}
                        </p>
                        <p className="mt-1 text-xs text-muted-warm">
                          {cls.student_count} học sinh · Mã: <span className="font-mono font-semibold text-ink">{cls.join_code}</span>
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-muted-warm">
                        <BookOpen className="size-3.5" /> Bài tập
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-muted-warm">
                        <ClipboardCheck className="size-3.5" /> Điểm danh
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </>
  )
}
