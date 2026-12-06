import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { AttendanceToggle } from '../../components/attendance/AttendanceBits'
import { SessionFormDialog } from '../../components/attendance/SessionFormDialog'
import { ConfirmDialog } from '../../components/Modal'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { Alert, Button, Input } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useClassContext } from '../../hooks/useClassContext'
import {
  deleteSession,
  getSession,
  getSessionAttendance,
  saveAttendance,
  updateSession,
  type AttendanceEntry,
  type SessionInput,
} from '../../lib/api/attendance'
import { listClassStudents, type ClassStudent } from '../../lib/api/classes'
import { countAttendance, formatSessionDate } from '../../lib/attendance'
import { cn } from '../../lib/cn'
import { dayjs, VN_TZ } from '../../lib/date'
import { toFriendlyError } from '../../lib/errors'
import type { AttendanceStatus, Session } from '../../lib/types'

interface Mark {
  status: AttendanceStatus
  note: string
}

export default function TakeAttendance() {
  const { cls } = useClassContext()
  const { sessionId = '' } = useParams()
  const loader = useCallback(
    () => Promise.all([getSession(sessionId), listClassStudents(cls.id), getSessionAttendance(sessionId)]),
    [sessionId, cls.id],
  )
  const { data, error, loading, reload } = useAsyncData(loader)
  const backLink = `/teacher/classes/${cls.id}/attendance`

  if (loading && !data) {
    return (
      <LoadingBlock label="Đang tải danh sách điểm danh…">
        <Skeleton className="h-8 w-64" />
        <div className="mt-4 space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      </LoadingBlock>
    )
  }
  if (error) return <ErrorState message={error} onRetry={reload} />
  const [session, students, existing] = data!
  if (!session || session.class_id !== cls.id) {
    return (
      <EmptyState
        title="Không tìm thấy buổi học"
        action={
          <Link to={backLink} className="text-sm font-medium text-coral-dark hover:underline">
            Về danh sách buổi học
          </Link>
        }
      >
        Buổi học không tồn tại hoặc đã bị xoá.
      </EmptyState>
    )
  }
  // key: đổi buổi học → khởi tạo lại form
  return (
    <AttendanceForm key={session.id} initialSession={session} students={students} existing={existing} backLink={backLink} />
  )
}

function buildInitial(students: ClassStudent[], existing: AttendanceEntry[]): Record<string, Mark> {
  const byId = new Map(existing.map((e) => [e.student_id, e]))
  return Object.fromEntries(
    students.map((s) => {
      const e = byId.get(s.id)
      return [s.id, { status: e?.status ?? 'present', note: e?.note ?? '' }]
    }),
  )
}

function AttendanceForm({
  initialSession,
  students,
  existing,
  backLink,
}: {
  initialSession: Session
  students: ClassStudent[]
  existing: AttendanceEntry[]
  backLink: string
}) {
  const navigate = useNavigate()
  const [session, setSession] = useState(initialSession)
  const [saved, setSaved] = useState(() => buildInitial(students, existing))
  const [marks, setMarks] = useState(saved)
  const [everSaved, setEverSaved] = useState(existing.length > 0)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [openNotes, setOpenNotes] = useState<Set<string>>(
    () => new Set(existing.filter((e) => e.note).map((e) => e.student_id)),
  )
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  /** Người dùng đã sửa gì đó so với lần lưu gần nhất */
  const hasChanges = useMemo(
    () =>
      students.some((s) => marks[s.id].status !== saved[s.id].status || marks[s.id].note.trim() !== saved[s.id].note.trim()),
    [students, marks, saved],
  )
  /** Cần bấm Lưu: có thay đổi, hoặc buổi chưa từng được lưu (mặc định có mặt cũng phải lưu) */
  const dirty = hasChanges || !everSaved
  const counts = useMemo(() => countAttendance(students.map((s) => marks[s.id].status)), [students, marks])

  // Cảnh báo khi đóng tab / tải lại trang mà còn thay đổi chưa lưu
  useEffect(() => {
    if (!hasChanges) return
    const handler = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [hasChanges])

  const setMark = (studentId: string, patch: Partial<Mark>) =>
    setMarks((m) => ({ ...m, [studentId]: { ...m[studentId], ...patch } }))

  const markAllPresent = () =>
    setMarks((m) => Object.fromEntries(Object.entries(m).map(([id, v]) => [id, { ...v, status: 'present' as const }])))

  const toggleNote = (studentId: string) =>
    setOpenNotes((set) => {
      const next = new Set(set)
      if (next.has(studentId)) next.delete(studentId)
      else next.add(studentId)
      return next
    })

  const save = async () => {
    setSaving(true)
    setSaveError(null)
    try {
      await saveAttendance(
        session.id,
        students.map((s) => ({
          student_id: s.id,
          status: marks[s.id].status,
          note: marks[s.id].note.trim() || null,
        })),
      )
      setSaved(marks)
      setEverSaved(true)
      setSavedAt(dayjs().tz(VN_TZ).format('HH:mm'))
    } catch (e) {
      console.error(e)
      setSaveError(toFriendlyError(e))
    } finally {
      setSaving(false)
    }
  }

  const leave = (e: React.MouseEvent) => {
    if (hasChanges && !window.confirm('Bạn có thay đổi chưa lưu. Rời trang mà không lưu?')) {
      e.preventDefault()
    }
  }

  return (
    <div className="pb-24">
      <Link to={backLink} onClick={leave} className="text-sm text-muted-warm hover:text-ink hover:underline">
        ← Danh sách buổi học
      </Link>

      <div className="mt-2 mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-ink sm:text-xl">{formatSessionDate(session.date)}</h2>
          {(session.period || session.note) && (
            <p className="text-sm [overflow-wrap:anywhere] text-muted-warm">
              {[session.period, session.note].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" className="min-h-9" onClick={() => setEditing(true)}>
            Sửa buổi
          </Button>
          <Button variant="ghost" className="min-h-9 text-status-danger hover:bg-status-danger-bg/30" onClick={() => setDeleting(true)}>
            Xoá buổi
          </Button>
        </div>
      </div>

      {students.length === 0 ? (
        <EmptyState title="Lớp chưa có học sinh">Thêm học sinh ở tab "Học sinh" rồi quay lại điểm danh.</EmptyState>
      ) : (
        <>
          {!everSaved && (
            <div className="mb-3">
              <Alert kind="info">Buổi này chưa lưu điểm danh. Mặc định tất cả học sinh có mặt — chỉ cần chọn em vắng rồi bấm Lưu.</Alert>
            </div>
          )}

          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-warm" aria-live="polite">
              <span className="font-semibold text-status-success">{counts.present}</span> có mặt ·{' '}
              <span className="font-semibold text-amber-700">{counts.late}</span> muộn ·{' '}
              <span className="font-semibold text-status-info">{counts.excused}</span> có phép ·{' '}
              <span className="font-semibold text-status-danger">{counts.absent}</span> không phép
            </p>
            <Button variant="secondary" className="min-h-9" onClick={markAllPresent} disabled={counts.present === students.length}>
              Đánh dấu tất cả có mặt
            </Button>
          </div>

          <ol className="divide-y divide-border-soft overflow-hidden rounded-[2rem] border border-border-warm bg-white shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
            {students.map((s, i) => {
              const mark = marks[s.id]
              const noteOpen = openNotes.has(s.id)
              const changed = everSaved && (mark.status !== saved[s.id].status || mark.note.trim() !== saved[s.id].note.trim())
              // (chỉ đánh dấu "đã sửa" khi buổi đã từng lưu)
              return (
                <li key={s.id} className={cn('px-3 py-3 sm:px-4', mark.status !== 'present' && 'bg-kem')}>
                  <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-4">
                    <div className="flex min-w-0 flex-1 items-baseline gap-2">
                      <span className="w-6 shrink-0 text-right text-sm text-muted-warm/60 tabular-nums">{i + 1}</span>
                      <div className="min-w-0">
                        <p className="font-medium [overflow-wrap:anywhere] text-ink">
                          {s.full_name}
                          {changed && <span className="ml-2 text-xs font-normal text-coral-dark">đã sửa</span>}
                        </p>
                        {s.student_code && <p className="text-xs text-muted-warm">{s.student_code}</p>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 lg:shrink-0">
                      <div className="min-w-0 flex-1">
                        <AttendanceToggle
                          name={`att-${s.id}`}
                          studentName={s.full_name}
                          value={mark.status}
                          onChange={(status) => setMark(s.id, { status })}
                          disabled={saving}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleNote(s.id)}
                        aria-expanded={noteOpen}
                        aria-controls={`note-${s.id}`}
                        aria-label={`Ghi chú cho ${s.full_name}`}
                        className={cn(
                          'inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-secondary',
                          mark.note.trim() ? 'text-coral-dark' : 'text-muted-warm/60',
                        )}
                      >
                        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />
                        </svg>
                      </button>
                    </div>
                  </div>
                  {noteOpen && (
                    <div id={`note-${s.id}`} className="mt-2 lg:ml-8">
                      <label htmlFor={`note-input-${s.id}`} className="sr-only">
                        Ghi chú cho {s.full_name}
                      </label>
                      <Input
                        id={`note-input-${s.id}`}
                        value={mark.note}
                        maxLength={300}
                        placeholder="VD: Ốm, có giấy xin phép"
                        onChange={(e) => setMark(s.id, { note: e.target.value })}
                        disabled={saving}
                      />
                    </div>
                  )}
                </li>
              )
            })}
          </ol>

          {/* Thanh lưu dính đáy màn hình — dễ bấm trên điện thoại */}
          <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border-warm bg-[rgba(253,252,248,.95)] backdrop-blur">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0 text-sm" aria-live="polite">
                {saveError ? (
                  <span role="alert" className="text-status-danger">
                    {saveError}
                  </span>
                ) : dirty ? (
                  <span className="text-amber-700">Chưa lưu</span>
                ) : savedAt ? (
                  <span className="text-status-success">Đã lưu lúc {savedAt}</span>
                ) : (
                  <span className="text-muted-warm">Đã lưu</span>
                )}
              </div>
              <Button onClick={save} loading={saving} disabled={!dirty} className="shrink-0 px-6">
                Lưu điểm danh
              </Button>
            </div>
          </div>
        </>
      )}

      <SessionFormDialog
        open={editing}
        onClose={() => setEditing(false)}
        initial={session}
        onSubmit={async (input: SessionInput) => {
          setSession(await updateSession(session.id, input))
          setEditing(false)
        }}
      />

      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        title="Xoá buổi học?"
        confirmLabel="Xoá buổi học"
        danger
        onConfirm={async () => {
          await deleteSession(session.id)
          navigate(backLink, { replace: true })
        }}
      >
        <p>
          Buổi <strong>{formatSessionDate(session.date)}</strong> và toàn bộ điểm danh của buổi này sẽ bị xoá vĩnh viễn
          {existing.length > 0 && <> ({existing.length} học sinh đã được điểm danh)</>}.
        </p>
      </ConfirmDialog>
    </div>
  )
}
