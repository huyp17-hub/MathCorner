import dayjs from 'dayjs'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  FileText,
  ListChecks,
  MessageCircle,
  Trophy,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { AvatarWithNote } from '../../components/AvatarWithNote'
import { ChatPanel } from '../../components/ChatPanel'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { useAuth } from '../../hooks/useAuth'
import { useAsyncData } from '../../hooks/useAsyncData'
import { listMyClassAssignments, type StudentAssignmentRow } from '../../lib/api/assignments'
import { listMyClassAttendance, type MyAttendanceRecord } from '../../lib/api/attendance'
import { getClass, listClassStudents } from '../../lib/api/classes'
import { listClassLessons, getLessonFileSignedUrl, type LessonWithFiles } from '../../lib/api/lessons'
import { cn } from '../../lib/cn'
import { formatDate } from '../../lib/date'
import {
  ATTENDANCE_STATUS_LABELS,
  SUBMISSION_STATUS_LABELS,
} from '../../lib/types'
import type { LessonFile } from '../../lib/types'

type Tab = 'assignments' | 'lessons' | 'chat' | 'attendance' | 'grades' | 'members'

const STATUS_TONE: Record<string, { bg: string; text: string }> = {
  present: { bg: 'bg-status-success-bg', text: 'text-status-success' },
  late: { bg: 'bg-status-warning-bg', text: 'text-status-warning' },
  absent: { bg: 'bg-status-danger-bg', text: 'text-status-danger' },
  excused: { bg: 'bg-secondary', text: 'text-muted-warm' },
}

const SUBMISSION_TONE: Record<string, { bg: string; text: string }> = {
  not_started: { bg: 'bg-secondary', text: 'text-muted-warm' },
  in_progress: { bg: 'bg-status-info-bg', text: 'text-status-info' },
  submitted: { bg: 'bg-status-info-bg', text: 'text-status-info' },
  graded: { bg: 'bg-status-success-bg', text: 'text-status-success' },
  late: { bg: 'bg-status-warning-bg', text: 'text-status-warning' },
}

export default function StudentClassDetail() {
  const { classId = '' } = useParams()
  const { user } = useAuth()
  const [tab, setTab] = useState<Tab>('assignments')

  const classLoader = useCallback(() => getClass(classId), [classId])
  const { data: cls, error, loading } = useAsyncData(classLoader)

  if (loading) {
    return (
      <LoadingBlock label="Đang tải lớp…">
        <Skeleton className="h-40" />
      </LoadingBlock>
    )
  }

  if (error || !cls || !user) {
    return (
      <div>
        <BackBtn />
        {error ? (
          <ErrorState message={error} />
        ) : (
          <div className="mt-4 rounded-[2rem] bg-white p-8 text-center shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
            <p className="font-semibold text-ink">Không tìm thấy lớp học.</p>
          </div>
        )}
      </div>
    )
  }

  const tabs: { id: Tab; label: string; icon: typeof ClipboardList }[] = [
    { id: 'assignments', label: 'BTVN', icon: ClipboardList },
    { id: 'lessons', label: 'Bài giảng', icon: BookOpen },
    { id: 'chat', label: 'Nhắn tin', icon: MessageCircle },
    { id: 'attendance', label: 'Điểm danh', icon: CalendarCheck },
    { id: 'grades', label: 'Điểm', icon: Trophy },
    { id: 'members', label: 'Thành viên', icon: Users },
  ]

  return (
    <div>
      <BackBtn />

      {/* Header */}
      <div className="mt-3 flex items-center gap-3">
        <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-peach text-ink">
          <BookOpen className="size-6" strokeWidth={1.75} />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight text-ink md:text-2xl">{cls.name}</h1>
          {cls.subject && <p className="text-sm text-muted-warm">{cls.subject}</p>}
        </div>
      </div>

      {/* Tabs */}
      <div className="no-scrollbar mt-4 flex gap-1 overflow-x-auto rounded-full border border-border bg-white p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            aria-pressed={tab === t.id}
            className={cn(
              'flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold transition-colors md:flex-1',
              tab === t.id
                ? 'bg-coral text-ink'
                : 'text-muted-warm hover:bg-secondary',
            )}
          >
            <t.icon className="size-4" strokeWidth={1.75} />
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {tab === 'assignments' && <AssignmentsTab classId={classId} studentId={user.id} />}
        {tab === 'lessons' && <LessonsTab classId={classId} />}
        {tab === 'chat' && <ChatPanel classId={classId} userId={user.id} userRole="student" />}
        {tab === 'attendance' && <AttendanceTab classId={classId} studentId={user.id} />}
        {tab === 'grades' && <GradesTab classId={classId} studentId={user.id} />}
        {tab === 'members' && <MembersTab classId={classId} />}
      </div>
    </div>
  )
}

function BackBtn() {
  const navigate = useNavigate()
  return (
    <button
      onClick={() => navigate('/student/classes')}
      className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-warm hover:text-ink"
    >
      <ArrowLeft className="size-4" strokeWidth={1.75} />
      Danh sách lớp
    </button>
  )
}

/* ───── Tab BTVN ───── */

function AssignmentsTab({ classId, studentId }: { classId: string; studentId: string }) {
  const [rows, setRows] = useState<StudentAssignmentRow[] | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    listMyClassAssignments(classId, studentId)
      .then(setRows)
      .catch(() => { setErr('Không tải được bài tập.'); setRows([]) })
  }, [classId, studentId])

  if (err) return <ErrorState message={err} />
  if (rows === null) {
    return (
      <div className="space-y-2">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}
      </div>
    )
  }
  if (rows.length === 0) {
    return <EmptyState title="Chưa có bài tập nào">Giáo viên sẽ giao bài sớm thôi!</EmptyState>
  }

  return (
    <div className="space-y-2">
      {rows.map((a) => {
        const sub = a.submissions?.[0]
        const status: string = sub?.status ?? 'not_started'
        const isLate = sub?.is_late ?? false
        const dueDate = dayjs(a.due_at)
        const overdue = !sub && dayjs().isAfter(dueDate)
        const urgent = !sub && !overdue && dueDate.diff(dayjs(), 'hour') < 24
        const Icon = a.type === 'quiz' ? ListChecks : FileText
        const action =
          status === 'graded' ? 'Xem lại'
          : status === 'in_progress' ? 'Tiếp tục'
          : status === 'submitted' ? 'Xem lại'
          : 'Làm bài'

        const toneKey = isLate ? 'late' : status
        const tone = SUBMISSION_TONE[toneKey] ?? SUBMISSION_TONE.not_started

        return (
          <Link key={a.id} to={`/student/assignments/${a.id}`} className="group block">
            <div className="rounded-[2rem] bg-white p-4 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)] transition-transform group-hover:-translate-y-0.5 group-hover:shadow-md">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold', 'bg-peach text-ink')}>
                      <Icon className="size-3.5" strokeWidth={2} />
                      {a.type === 'quiz' ? 'Trắc nghiệm' : 'Tự luận'}
                    </span>
                    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold', tone.bg, tone.text)}>
                      {isLate ? 'Nộp muộn' : SUBMISSION_STATUS_LABELS[status as keyof typeof SUBMISSION_STATUS_LABELS] ?? 'Chưa làm'}
                    </span>
                    {overdue && (
                      <span className="inline-flex items-center rounded-full bg-status-danger-bg px-2 py-0.5 text-xs font-semibold text-status-danger">
                        Quá hạn
                      </span>
                    )}
                    {urgent && (
                      <span className="inline-flex items-center rounded-full bg-status-warning-bg px-2 py-0.5 text-xs font-semibold text-status-warning">
                        Sắp hết hạn
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 truncate font-semibold text-ink">{a.title}</p>
                  <p className="text-sm text-muted-warm">
                    {a.type === 'quiz' && status === 'not_started' && a.max_score != null && `${a.max_score} điểm · `}
                    Hạn: {dayjs(a.due_at).format('DD/MM HH:mm')}
                    {status === 'graded' && sub?.score != null && sub?.max_score != null && (
                      <span className="font-semibold text-ink"> · {sub.score}/{sub.max_score} điểm</span>
                    )}
                  </p>
                </div>
                <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-status-info">
                  {action}
                  <ArrowRight className="size-4" strokeWidth={2} />
                </span>
              </div>
            </div>
          </Link>
        )
      })}
    </div>
  )
}

/* ───── Tab Điểm danh ───── */

function AttendanceTab({ classId, studentId }: { classId: string; studentId: string }) {
  const [rows, setRows] = useState<MyAttendanceRecord[] | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    listMyClassAttendance(studentId, classId)
      .then(setRows)
      .catch(() => { setErr('Không tải được điểm danh.'); setRows([]) })
  }, [classId, studentId])

  const stats = useMemo(() => {
    if (!rows) return null
    const total = rows.length
    const present = rows.filter((r) => r.status === 'present').length
    const late = rows.filter((r) => r.status === 'late').length
    const absent = rows.filter((r) => r.status === 'absent' || r.status === 'excused').length
    return { total, present, late, absent }
  }, [rows])

  if (err) return <ErrorState message={err} />
  if (rows === null) return <Skeleton className="h-40" />

  return (
    <div>
      {stats && stats.total > 0 && (
        <div className="mb-4 grid grid-cols-3 gap-2">
          <StatCard label="Có mặt" value={stats.present + stats.late} total={stats.total} tone="ok" />
          <StatCard label="Đi muộn" value={stats.late} total={stats.total} tone="warn" />
          <StatCard label="Vắng" value={stats.absent} total={stats.total} tone="danger" />
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyState title="Chưa có dữ liệu điểm danh">Điểm danh sẽ xuất hiện sau buổi học đầu tiên.</EmptyState>
      ) : (
        <div className="space-y-1.5">
          {rows.map((r, i) => {
            const tone = STATUS_TONE[r.status] ?? STATUS_TONE.excused
            return (
              <div key={i} className="flex items-center justify-between rounded-[2rem] bg-white p-3 px-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
                <div>
                  <p className="text-sm font-semibold text-ink">{formatDate(r.session.date)}</p>
                  {r.session.period && <p className="text-xs text-muted-warm">{r.session.period}</p>}
                </div>
                <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold', tone.bg, tone.text)}>
                  {ATTENDANCE_STATUS_LABELS[r.status]}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function StatCard({
  label, value, total, tone,
}: {
  label: string; value: number; total: number; tone: 'ok' | 'warn' | 'danger'
}) {
  const fg = tone === 'ok' ? 'text-status-success' : tone === 'warn' ? 'text-status-warning' : 'text-status-danger'
  const bg = tone === 'ok' ? 'bg-status-success-bg' : tone === 'warn' ? 'bg-status-warning-bg' : 'bg-status-danger-bg'
  return (
    <div className="rounded-[2rem] bg-white p-3 text-center shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
      <p className={cn('text-2xl font-bold', fg)}>{value}</p>
      <p className="text-xs text-muted-warm">{label}</p>
      <div className="mx-auto mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
        <div className={cn('h-full rounded-full', bg)} style={{ width: `${total ? (value / total) * 100 : 0}%` }} />
      </div>
    </div>
  )
}

/* ───── Tab Bài giảng ───── */

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1048576).toFixed(1)} MB`
}

const FILE_COLOR: Record<string, string> = {
  pdf: 'text-status-danger',
  doc: 'text-status-info',
  docx: 'text-status-info',
  ppt: 'text-status-warning',
  pptx: 'text-status-warning',
  xls: 'text-status-success',
  xlsx: 'text-status-success',
}

function fileIconColor(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  return FILE_COLOR[ext] ?? 'text-muted-warm'
}

function LessonsTab({ classId }: { classId: string }) {
  const [lessons, setLessons] = useState<LessonWithFiles[] | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    listClassLessons(classId)
      .then(setLessons)
      .catch(() => { setErr('Không tải được bài giảng.'); setLessons([]) })
  }, [classId])

  if (err) return <ErrorState message={err} />
  if (lessons === null) return <Skeleton className="h-40" />
  if (lessons.length === 0) {
    return (
      <EmptyState title="Chưa có bài giảng nào">
        Giáo viên sẽ đăng tài liệu sớm thôi!
      </EmptyState>
    )
  }

  const grouped = new Map<string, LessonWithFiles[]>()
  for (const l of lessons) {
    const key = l.topic || 'Chưa phân chương'
    if (!grouped.has(key)) grouped.set(key, [])
    grouped.get(key)!.push(l)
  }

  return (
    <div className="space-y-5">
      {Array.from(grouped.entries()).map(([chapter, items]) => (
        <div key={chapter}>
          <div className="mb-2 flex items-center gap-2">
            <span className="text-sm font-bold text-ink">{chapter}</span>
            <span className="text-xs text-muted-warm">({items.length} bài)</span>
          </div>
          <div className="space-y-2">
            {items.map((lesson) => (
              <LessonCard
                key={lesson.id}
                lesson={lesson}
                expanded={expanded === lesson.id}
                onToggle={() => setExpanded(expanded === lesson.id ? null : lesson.id)}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function LessonCard({ lesson, expanded, onToggle }: { lesson: LessonWithFiles; expanded: boolean; onToggle: () => void }) {
  const handleFileClick = async (f: LessonFile) => {
    if (f.url) {
      window.open(f.url, '_blank')
      return
    }
    if (!f.storage_path) return
    try {
      const url = await getLessonFileSignedUrl(f.storage_path)
      window.open(url, '_blank')
    } catch (e) {
      console.error(e)
    }
  }

  return (
    <div className="overflow-hidden rounded-[2rem] bg-white shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
      <button onClick={onToggle} className="flex w-full items-center gap-3 p-4 text-left">
        <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-peach">
          <BookOpen className="size-5 text-ink/70" strokeWidth={1.75} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">{lesson.title}</p>
          {lesson.description && (
            <p className="mt-0.5 text-sm text-muted-warm line-clamp-2">{lesson.description}</p>
          )}
          {!expanded && lesson.files.length > 0 && (
            <p className="mt-1 text-xs text-coral-dark">
              📎 {lesson.files.length} tài liệu đính kèm
            </p>
          )}
        </div>
        {expanded
          ? <ChevronDown className="size-5 shrink-0 text-muted-warm transition-transform" strokeWidth={1.75} />
          : <ChevronRight className="size-5 shrink-0 text-muted-warm transition-transform" strokeWidth={1.75} />}
      </button>

      {expanded && (
        <div className="border-t border-border bg-secondary/30 px-4 pb-4 pt-3">
          {lesson.files.length > 0 ? (
            <div className="space-y-2">
              {lesson.files.map((f) => (
                <button
                  key={f.id}
                  onClick={() => handleFileClick(f)}
                  className="flex w-full items-center gap-3 rounded-xl bg-white px-3.5 py-2.5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                >
                  <FileText className={cn('size-5 shrink-0', fileIconColor(f.file_name))} strokeWidth={1.75} />
                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{f.file_name}</span>
                    <span className="text-xs text-muted-warm">{f.size_bytes != null ? formatFileSize(f.size_bytes) : ''}</span>
                  </div>
                  <ExternalLink className="size-4 shrink-0 text-coral-dark" strokeWidth={1.75} />
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-warm">Chưa có tài liệu đính kèm.</p>
          )}
        </div>
      )}
    </div>
  )
}

/* ───── Tab Điểm ───── */

function GradesTab({ classId, studentId }: { classId: string; studentId: string }) {
  const [rows, setRows] = useState<StudentAssignmentRow[] | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    listMyClassAssignments(classId, studentId)
      .then((all) => setRows(all.filter((a) => {
        const sub = a.submissions?.[0]
        return sub && (sub.status === 'graded' || sub.status === 'submitted')
      })))
      .catch(() => { setErr('Không tải được điểm.'); setRows([]) })
  }, [classId, studentId])

  const avg = useMemo(() => {
    if (!rows) return null
    const scored = rows.filter((r) => {
      const sub = r.submissions?.[0]
      return sub?.score != null && sub?.max_score
    })
    if (scored.length === 0) return null
    const pct = scored.reduce((s, r) => {
      const sub = r.submissions[0]
      return s + (sub.score! / sub.max_score!) * 10
    }, 0) / scored.length
    return pct.toFixed(1)
  }, [rows])

  if (err) return <ErrorState message={err} />
  if (rows === null) return <Skeleton className="h-40" />

  return (
    <div>
      {avg && (
        <div className="mb-4 rounded-[2rem] bg-white p-4 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
          <div className="flex items-center gap-3">
            <div className="grid size-12 place-items-center rounded-2xl bg-status-success-bg text-status-success">
              <Trophy className="size-6" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-sm text-muted-warm">Điểm trung bình (thang 10)</p>
              <p className="text-2xl font-bold text-ink">{avg}</p>
            </div>
          </div>
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyState title="Chưa có bài nào được chấm điểm">Điểm sẽ hiện ở đây sau khi giáo viên chấm bài.</EmptyState>
      ) : (
        <div className="space-y-1.5">
          {rows.map((a) => {
            const sub = a.submissions?.[0]
            return (
              <Link key={a.id} to={`/student/assignments/${a.id}`} className="group block">
                <div className="flex items-center justify-between rounded-[2rem] bg-white p-3 px-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)] transition-transform group-hover:-translate-y-0.5">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">{a.title}</p>
                    <p className="text-xs text-muted-warm">
                      {a.type === 'quiz' ? 'Trắc nghiệm' : 'Tự luận'} · {dayjs(a.due_at).format('DD/MM/YYYY')}
                    </p>
                  </div>
                  <div className="text-right">
                    {sub?.score != null && sub?.max_score != null ? (
                      <>
                        <p className="text-lg font-bold text-ink">{sub.score}/{sub.max_score}</p>
                        <p className="text-xs text-muted-warm">
                          {((sub.score / sub.max_score) * 10).toFixed(1)}/10
                        </p>
                      </>
                    ) : (
                      <span className="inline-flex rounded-full bg-status-info-bg px-2.5 py-0.5 text-xs font-semibold text-status-info">
                        Chờ chấm
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* ───── Tab Thành viên ───── */

function MembersTab({ classId }: { classId: string }) {
  const loader = useCallback(() => listClassStudents(classId), [classId])
  const { data: students, error, loading } = useAsyncData(loader)

  if (loading) return <Skeleton className="h-40" />
  if (error) return <ErrorState message={error} />
  if (!students || students.length === 0) return <EmptyState title="Chưa có thành viên nào" />

  return (
    <ul className="divide-y divide-border-soft overflow-hidden rounded-[2rem] border border-border-warm bg-white shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
      {students.map((s) => (
        <li key={s.id}>
          <Link
            to={`/student/profile/${s.id}`}
            className="flex items-center gap-3 px-4 py-3 hover:bg-kem/30"
          >
            <AvatarWithNote
              avatarUrl={s.avatar_url}
              fullName={s.full_name}
              role="student"
              note={s.note}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-ink">{s.full_name}</p>
              {s.student_code && (
                <p className="text-xs text-muted-warm">{s.student_code}</p>
              )}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}
