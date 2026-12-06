import { ArrowLeft, Camera, LogOut, MessageCircle, Pencil, User } from 'lucide-react'
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Button, Input, Field, Alert } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { getAvatarPublicUrl, updateNote, updateProfile, uploadAvatar } from '../lib/api/profile'
import { cn } from '../lib/cn'
import { toFriendlyError } from '../lib/errors'
import { ROLE_LABELS, type Role } from '../lib/types'

const AVATAR_MAX_BYTES = 2 * 1024 * 1024
const AVATAR_ACCEPT = 'image/png,image/jpeg,image/webp'

const AVATAR_BG: Record<Role, string> = {
  student: 'bg-peach',
  teacher: 'bg-sage',
  parent: 'bg-lavender',
}

export default function UserProfile() {
  const { user, profile, role, signOut, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)

  const [editing, setEditing] = useState(false)
  const [fullName, setFullName] = useState(profile?.full_name ?? '')
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [dob, setDob] = useState(profile?.date_of_birth ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)

  if (!user || !profile) return null

  const avatarPath = profile.avatar_url
  const avatarUrl = avatarPath
    ? (avatarPath.startsWith('http') ? avatarPath : getAvatarPublicUrl(avatarPath)) + '?t=' + Date.now()
    : null

  async function handleAvatarChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > AVATAR_MAX_BYTES) {
      setError('Ảnh vượt quá 2 MB.')
      return
    }
    setError(null)
    setUploading(true)
    try {
      await uploadAvatar(user!.id, file)
      await refreshProfile()
      setSuccess('Đã cập nhật ảnh đại diện.')
    } catch {
      setError('Không tải ảnh lên được. Bạn thử lại nhé.')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    const trimmed = fullName.trim()
    if (!trimmed) {
      setError('Họ tên không được để trống.')
      return
    }
    setError(null)
    setSuccess(null)
    setSaving(true)
    try {
      await updateProfile(user!.id, {
        full_name: trimmed,
        phone: phone.trim() || null,
        date_of_birth: dob || null,
      })
      await refreshProfile()
      setEditing(false)
      setSuccess('Đã lưu thông tin.')
    } catch (err) {
      setError(toFriendlyError(err))
    } finally {
      setSaving(false)
    }
  }

  function startEdit() {
    setFullName(profile!.full_name)
    setPhone(profile!.phone ?? '')
    setDob(profile!.date_of_birth ?? '')
    setEditing(true)
    setError(null)
    setSuccess(null)
  }

  async function handleSignOut() {
    await signOut()
    navigate('/login', { replace: true })
  }

  const initials = profile.full_name
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

  return (
    <div className="mx-auto max-w-md space-y-6">
      <button
        onClick={() => navigate(role ? `/${role}` : '/')}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-warm hover:text-ink"
      >
        <ArrowLeft className="size-4" strokeWidth={1.75} />
        Quay lại
      </button>

      <div className="flex flex-col items-center gap-3">
        <div className="relative">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={profile.full_name}
              className="size-28 rounded-full border-4 border-coral-mist object-cover"
            />
          ) : (
            <div
              className={cn(
                'grid size-28 place-items-center rounded-full border-4 border-coral-mist text-3xl font-bold text-ink',
                AVATAR_BG[role ?? 'student'],
              )}
            >
              {initials || <User className="size-10" strokeWidth={1.75} />}
            </div>
          )}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="absolute bottom-0 right-0 grid size-9 place-items-center rounded-full border-2 border-white bg-coral text-ink shadow-md transition-transform hover:scale-110 active:scale-95 disabled:opacity-50"
            aria-label="Đổi ảnh đại diện"
          >
            <Camera className="size-4" strokeWidth={2} />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept={AVATAR_ACCEPT}
            onChange={handleAvatarChange}
            className="hidden"
          />
        </div>
        {uploading && <p className="text-sm text-muted-warm">Đang tải ảnh lên...</p>}

        <NoteEditor currentNote={profile.note} onSaved={refreshProfile} />
      </div>

      <div className="rounded-[2rem] border border-border bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight text-ink">Thông tin cá nhân</h2>
          {!editing && (
            <Button variant="secondary" onClick={startEdit}>
              <Pencil className="size-4" strokeWidth={1.75} />
              Sửa
            </Button>
          )}
        </div>

        {editing ? (
          <form onSubmit={handleSave} className="space-y-4">
            <Field label="Họ tên" htmlFor="prof-name">
              <Input
                id="prof-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </Field>
            <Field label="Ngày sinh" htmlFor="prof-dob">
              <Input
                id="prof-dob"
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
              />
            </Field>
            <Field label="Số điện thoại" htmlFor="prof-phone">
              <Input
                id="prof-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Chưa có"
              />
            </Field>
            <div className="flex gap-2">
              <Button type="submit" loading={saving}>
                Lưu
              </Button>
              <Button variant="secondary" onClick={() => setEditing(false)} disabled={saving}>
                Huỷ
              </Button>
            </div>
          </form>
        ) : (
          <dl className="space-y-3 text-sm">
            <Row label="Họ tên" value={profile.full_name} />
            <Row label="Vai trò" value={ROLE_LABELS[profile.role]} />
            {profile.student_code && <Row label="Mã học sinh" value={profile.student_code} />}
            <Row label="Ngày sinh" value={profile.date_of_birth ?? 'Chưa có'} />
            <Row label="Số điện thoại" value={profile.phone || 'Chưa có'} />
            <Row label="Email" value={user.email ?? 'Chưa có'} />
          </dl>
        )}

        {error && (
          <div className="mt-4"><Alert>{error}</Alert></div>
        )}
        {success && (
          <div className="mt-4"><Alert kind="success">{success}</Alert></div>
        )}
      </div>

      <Button
        variant="secondary"
        className="w-full text-muted-warm"
        onClick={handleSignOut}
      >
        <LogOut className="size-4" strokeWidth={1.75} />
        Đăng xuất
      </Button>
    </div>
  )
}

function NoteEditor({ currentNote, onSaved }: { currentNote: string | null; onSaved: () => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState(currentNote ?? '')
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    setSaving(true)
    try {
      await updateNote(note.trim() || null)
      await onSaved()
      setEditing(false)
    } catch {
      // silent
    } finally {
      setSaving(false)
    }
  }

  if (!editing) {
    return (
      <button
        onClick={() => { setNote(currentNote ?? ''); setEditing(true) }}
        className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-border-warm bg-white px-3 py-1.5 text-xs font-medium text-muted-warm shadow-sm hover:bg-kem/50 hover:text-ink"
      >
        <MessageCircle className="size-3.5" strokeWidth={1.75} />
        {currentNote || 'Thêm ghi chú...'}
      </button>
    )
  }

  return (
    <div className="mt-1 flex items-center gap-2">
      <input
        type="text"
        maxLength={60}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Viết ghi chú ngắn..."
        autoFocus
        className="w-48 rounded-full border border-border-warm bg-white px-3 py-1.5 text-xs text-ink placeholder:text-muted-warm/50 focus:border-coral focus:outline-none focus:ring-2 focus:ring-coral/30"
        onKeyDown={(e) => { if (e.key === 'Enter') handleSave() }}
      />
      <Button onClick={handleSave} loading={saving} className="!h-7 !px-3 !text-xs">
        Lưu
      </Button>
      <button onClick={() => setEditing(false)} className="text-xs text-muted-warm hover:text-ink">
        Huỷ
      </button>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-warm">{label}</dt>
      <dd className="font-semibold text-ink">{value}</dd>
    </div>
  )
}
