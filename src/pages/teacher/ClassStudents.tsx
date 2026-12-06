import { useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AvatarWithNote } from '../../components/AvatarWithNote'
import { AddStudentsDialog } from '../../components/classes/AddStudentsDialog'
import { EditStudentDialog } from '../../components/classes/EditStudentDialog'
import { ConfirmDialog, Modal } from '../../components/Modal'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { Alert, Button, Input } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useClassContext } from '../../hooks/useClassContext'
import {
  listClassStudents,
  regenerateJoinCode,
  removeStudentFromClass,
  resetStudentPassword,
  updateStudent,
  type ClassStudent,
} from '../../lib/api/classes'
import { displayAccount, isManagedAccount } from '../../lib/auth'
import { formatDate } from '../../lib/date'
import { normalizeSearch } from '../../lib/text'
import type { ClassRow } from '../../lib/types'

/** Tab "Học sinh" của trang lớp: mã lớp + danh sách học sinh */
export default function ClassStudents() {
  const { cls, setCls } = useClassContext()
  const [regenerating, setRegenerating] = useState(false)
  const [adding, setAdding] = useState(false)

  return (
    <>
      <JoinCodeCard code={cls.join_code} onRegenerate={() => setRegenerating(true)} />

      <StudentsSection cls={cls} onAdd={() => setAdding(true)} addOpen={adding} onAddClose={() => setAdding(false)} />

      <ConfirmDialog
        open={regenerating}
        onClose={() => setRegenerating(false)}
        title="Tạo mã lớp mới?"
        confirmLabel="Tạo mã mới"
        onConfirm={async () => {
          const code = await regenerateJoinCode(cls.id)
          setCls({ ...cls, join_code: code })
        }}
      >
        <p>
          Mã cũ <strong className="font-mono">{cls.join_code}</strong> sẽ hết hiệu lực ngay. Học sinh đã ở trong lớp
          không bị ảnh hưởng.
        </p>
      </ConfirmDialog>
    </>
  )
}

function JoinCodeCard({ code, onRegenerate }: { code: string; onRegenerate: () => void }) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section
      aria-labelledby="join-code-title"
      className="mb-6 flex flex-col gap-4 rounded-[2rem] border border-border-warm bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)] sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <h2 id="join-code-title" className="text-sm font-medium text-muted-warm">
          Mã lớp
        </h2>
        <p className="mt-1 font-mono text-3xl font-bold tracking-[0.3em] text-coral-dark">{code}</p>
        <p className="mt-1 text-xs text-muted-warm">Học sinh nhập mã này ở mục "Lớp của em" để vào lớp.</p>
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={copy}>
          {copied ? 'Đã sao chép' : 'Sao chép'}
        </Button>
        <Button variant="ghost" onClick={onRegenerate}>
          Tạo mã mới
        </Button>
      </div>
      <span className="sr-only" role="status" aria-live="polite">
        {copied ? 'Đã sao chép mã lớp' : ''}
      </span>
    </section>
  )
}

function StudentsSection({
  cls,
  onAdd,
  addOpen,
  onAddClose,
}: {
  cls: ClassRow
  onAdd: () => void
  addOpen: boolean
  onAddClose: () => void
}) {
  const loader = useCallback(() => listClassStudents(cls.id), [cls.id])
  const { data: students, error, loading, reload, setData } = useAsyncData(loader)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<ClassStudent | null>(null)
  const [removing, setRemoving] = useState<ClassStudent | null>(null)
  const [resetting, setResetting] = useState<ClassStudent | null>(null)
  const [newPassword, setNewPassword] = useState<{ name: string; login: string; password: string } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = normalizeSearch(query)
    if (!students || !q) return students ?? []
    return students.filter(
      (s) =>
        normalizeSearch(s.full_name).includes(q) ||
        normalizeSearch(s.student_code ?? '').includes(q) ||
        normalizeSearch(displayAccount(s.email)).includes(q),
    )
  }, [students, query])

  return (
    <section aria-labelledby="students-title">
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="students-title" tabIndex={-1} className="text-lg font-bold text-ink focus:outline-none">
          Học sinh {students && <span className="font-normal text-muted-warm">({students.length})</span>}
        </h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          {students && students.length > 0 && (
            <>
              <label htmlFor="student-search" className="sr-only">
                Tìm học sinh
              </label>
              <Input
                id="student-search"
                type="search"
                placeholder="Tìm theo tên, mã HS…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="sm:w-60"
              />
            </>
          )}
          <Button onClick={onAdd}>+ Thêm học sinh</Button>
        </div>
      </div>

      <div aria-live="polite" className="empty:hidden mb-3">
        {notice && <Alert kind="success">{notice}</Alert>}
      </div>

      {loading && !students ? (
        <LoadingBlock label="Đang tải danh sách học sinh…">
          <div className="space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        </LoadingBlock>
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : students && students.length === 0 ? (
        <EmptyState title="Lớp chưa có học sinh" action={<Button onClick={onAdd}>Thêm học sinh</Button>}>
          Gửi mã lớp <strong className="font-mono">{cls.join_code}</strong> cho học sinh, hoặc tạo tài khoản từ danh
          sách Excel.
        </EmptyState>
      ) : filtered.length === 0 ? (
        <EmptyState
          title={`Không có học sinh nào khớp "${query}"`}
          action={
            <Button variant="secondary" onClick={() => setQuery('')}>
              Xoá tìm kiếm
            </Button>
          }
        />
      ) : (
        <ol className="divide-y divide-border-soft overflow-hidden rounded-[2rem] border border-border-warm bg-white shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
          {filtered.map((s, i) => (
            <li key={s.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
              <span className="hidden w-8 shrink-0 text-sm text-muted-warm/60 tabular-nums sm:block">{i + 1}</span>
              <AvatarWithNote
                avatarUrl={s.avatar_url}
                fullName={s.full_name}
                role="student"
                note={s.note}
                profileLink={`/teacher/profile/${s.id}`}
              />
              <div className="min-w-0 flex-1">
                <Link to={`/teacher/profile/${s.id}`} className="font-medium [overflow-wrap:anywhere] text-ink hover:text-coral-dark hover:underline">{s.full_name}</Link>
                <p className="text-sm [overflow-wrap:anywhere] text-muted-warm">
                  {s.student_code && <span>{s.student_code} · </span>}
                  <span className={isManagedAccount(s.email) ? 'font-mono' : ''}>{displayAccount(s.email)}</span>
                  <span className="hidden md:inline"> · vào lớp {formatDate(s.joined_at)}</span>
                </p>
              </div>
              <div className="-ml-2 flex flex-wrap gap-1 sm:ml-0">
                <Button variant="ghost" className="min-h-9 px-2" onClick={() => setEditing(s)} aria-label={`Sửa ${s.full_name}`}>
                  Sửa
                </Button>
                {isManagedAccount(s.email) && (
                  <Button
                    variant="ghost"
                    className="min-h-9 px-2"
                    onClick={() => setResetting(s)}
                    aria-label={`Đặt lại mật khẩu cho ${s.full_name}`}
                  >
                    Đặt lại mật khẩu
                  </Button>
                )}
                <Button
                  variant="ghost"
                  className="min-h-9 px-2 text-status-danger hover:bg-status-danger-bg/30"
                  onClick={() => setRemoving(s)}
                  aria-label={`Xoá ${s.full_name} khỏi lớp`}
                >
                  Xoá khỏi lớp
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}

      <AddStudentsDialog
        open={addOpen}
        onClose={onAddClose}
        classId={cls.id}
        className={cls.name}
        joinCode={cls.join_code}
        onAdded={reload}
      />

      <EditStudentDialog
        student={editing}
        onClose={() => setEditing(null)}
        onSubmit={async (input) => {
          if (!editing) return
          await updateStudent(editing.id, input)
          setData((list) => list?.map((x) => (x.id === editing.id ? { ...x, ...input } : x)))
          setNotice(`Đã cập nhật thông tin ${input.full_name}.`)
          setEditing(null)
        }}
      />

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Xoá học sinh khỏi lớp?"
        confirmLabel="Xoá khỏi lớp"
        danger
        onConfirm={async () => {
          if (!removing) return
          await removeStudentFromClass(cls.id, removing.id)
          setData((list) => list?.filter((x) => x.id !== removing.id))
          setNotice(`Đã xoá ${removing.full_name} khỏi lớp.`)
          document.getElementById('students-title')?.focus()
        }}
      >
        <p>
          <strong>{removing?.full_name}</strong> sẽ không còn thấy lớp này. Tài khoản của học sinh và các bài đã nộp
          vẫn được giữ; có thể thêm lại học sinh vào lớp sau.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={!!resetting}
        onClose={() => setResetting(null)}
        title="Đặt lại mật khẩu?"
        confirmLabel="Đặt lại"
        onConfirm={async () => {
          if (!resetting) return
          const res = await resetStudentPassword(cls.id, resetting.id)
          setNewPassword({ name: resetting.full_name, ...res })
        }}
      >
        <p>
          Mật khẩu hiện tại của <strong>{resetting?.full_name}</strong> sẽ không dùng được nữa. Mật khẩu mới sẽ hiển
          thị một lần để bạn đưa cho học sinh.
        </p>
      </ConfirmDialog>

      <Modal
        open={!!newPassword}
        onClose={() => setNewPassword(null)}
        title="Mật khẩu mới"
        description={newPassword?.name}
        footer={<Button onClick={() => setNewPassword(null)}>Xong</Button>}
      >
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted-warm">Tên đăng nhập</dt>
          <dd className="font-mono font-semibold">{newPassword?.login}</dd>
          <dt className="text-muted-warm">Mật khẩu</dt>
          <dd className="font-mono font-semibold">{newPassword?.password}</dd>
        </dl>
        <p className="mt-4 text-xs text-muted-warm">Mật khẩu chỉ hiển thị một lần. Hãy ghi lại trước khi đóng.</p>
      </Modal>
    </section>
  )
}
