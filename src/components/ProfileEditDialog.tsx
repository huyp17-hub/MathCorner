import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { getAvatarPublicUrl, updateProfile, uploadAvatar } from '../lib/api/profile'
import { cn } from '../lib/cn'
import { toFriendlyError } from '../lib/errors'
import { ROLE_LABELS, type Role } from '../lib/types'
import { Modal } from './Modal'
import { Alert, Button, Field, Input } from './ui'
import { Camera } from 'lucide-react'

const AVATAR_BG: Record<Role, string> = {
  student: 'bg-peach',
  teacher: 'bg-sage',
  parent: 'bg-lavender',
}

export function ProfileEditDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, profile, role, displayName, refreshProfile } = useAuth()
  const fileRef = useRef<HTMLInputElement>(null)

  const [fullName, setFullName] = useState('')
  const [dob, setDob] = useState('')
  const [phone, setPhone] = useState('')
  const [studentCode, setStudentCode] = useState('')

  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    if (open && profile) {
      setFullName(profile.full_name)
      setDob(profile.date_of_birth ?? '')
      setPhone(profile.phone ?? '')
      setStudentCode(profile.student_code ?? '')
      setAvatarPreview(null)
      setAvatarFile(null)
      setError(null)
      setSuccess(false)
    }
  }, [open, profile])

  const currentAvatarUrl = profile?.avatar_url
    ? getAvatarPublicUrl(profile.avatar_url) + '?t=' + Date.parse(profile.created_at)
    : user?.user_metadata?.avatar_url ?? null

  const displayUrl = avatarPreview ?? currentAvatarUrl

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      setError('Ảnh không được lớn hơn 2 MB.')
      return
    }
    setAvatarFile(file)
    setAvatarPreview(URL.createObjectURL(file))
    setError(null)
  }

  const handleSave = async () => {
    if (!profile || !user) return
    setSaving(true)
    setError(null)
    setSuccess(false)

    try {
      if (avatarFile) {
        setUploading(true)
        await uploadAvatar(user.id, avatarFile)
        setUploading(false)
      }

      await updateProfile(user.id, {
        full_name: fullName.trim() || profile.full_name,
        date_of_birth: dob || null,
        phone: phone.trim() || null,
      })

      await refreshProfile()
      setSuccess(true)
      setAvatarFile(null)
      setAvatarPreview(null)
      setTimeout(() => onClose(), 800)
    } catch (e) {
      setUploading(false)
      setError(toFriendlyError(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Chỉnh sửa hồ sơ"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Huỷ
          </Button>
          <Button onClick={handleSave} loading={saving}>
            {uploading ? 'Đang tải ảnh…' : 'Lưu'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {error && <Alert>{error}</Alert>}
        {success && <Alert kind="success">Đã lưu thành công!</Alert>}

        {/* Avatar */}
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="group relative"
            aria-label="Đổi ảnh đại diện"
          >
            {displayUrl ? (
              <img
                src={displayUrl}
                alt={displayName}
                className="size-20 rounded-full border-4 border-white object-cover shadow-md"
              />
            ) : (
              <span
                className={cn(
                  'grid size-20 place-items-center rounded-full border-4 border-white text-2xl font-bold text-ink shadow-md',
                  AVATAR_BG[role ?? 'student'],
                )}
              >
                {(displayName.charAt(0) || '?').toUpperCase()}
              </span>
            )}
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-ink/0 transition-colors group-hover:bg-ink/30">
              <Camera className="size-6 text-white opacity-0 transition-opacity group-hover:opacity-100" />
            </span>
          </button>
          <p className="text-xs text-muted-warm">Bấm để đổi ảnh (JPG, PNG, tối đa 2 MB)</p>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>

        {/* Info */}
        <Field label="Họ và tên" htmlFor="edit-name">
          <Input
            id="edit-name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Nguyễn Văn A"
          />
        </Field>

        <Field label="Ngày sinh" htmlFor="edit-dob">
          <Input
            id="edit-dob"
            type="date"
            value={dob}
            onChange={(e) => setDob(e.target.value)}
          />
        </Field>

        {role === 'student' && (
          <Field label="Mã học sinh" htmlFor="edit-scode" hint="Mã do giáo viên cấp, bạn không tự sửa được.">
            <Input
              id="edit-scode"
              value={studentCode}
              disabled
              className="bg-secondary"
            />
          </Field>
        )}

        {(role === 'parent' || role === 'teacher') && (
          <Field label="Số điện thoại" htmlFor="edit-phone">
            <Input
              id="edit-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0912345678"
            />
          </Field>
        )}

        <div className="rounded-xl bg-secondary px-3 py-2 text-xs text-muted-warm">
          <span className="font-medium">{ROLE_LABELS[role ?? 'student']}</span>
          {user?.email && <span className="ml-2">· {user.email}</span>}
        </div>
      </div>
    </Modal>
  )
}
