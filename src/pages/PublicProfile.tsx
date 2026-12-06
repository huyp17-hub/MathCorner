import { ArrowLeft, GraduationCap, User } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ErrorState, Skeleton } from '../components/StateViews'
import { useAsyncData } from '../hooks/useAsyncData'
import { useAuth } from '../hooks/useAuth'
import { getAvatarPublicUrl, getPublicProfile } from '../lib/api/profile'
import { cn } from '../lib/cn'
import { ROLE_LABELS, type Role } from '../lib/types'
import { supabase } from '../lib/supabase'

const AVATAR_BG: Record<Role, string> = {
  student: 'bg-peach',
  teacher: 'bg-sage',
  parent: 'bg-lavender',
}

export default function PublicProfile() {
  const { userId } = useParams<{ userId: string }>()
  const { role: myRole } = useAuth()
  const navigate = useNavigate()

  const profileLoader = useCallback(() => {
    if (!userId) return Promise.resolve(null)
    return getPublicProfile(userId)
  }, [userId])

  const classesLoader = useCallback(async () => {
    if (!userId) return []
    const me = (await supabase.auth.getUser()).data.user?.id
    if (!me || me === userId) return []
    const { data } = await supabase.rpc('common_classes', { p_other: userId }).throwOnError()
    return (data ?? []) as Array<{ id: string; name: string }>
  }, [userId])

  const { data: profile, error, loading } = useAsyncData(profileLoader)
  const { data: commonClasses } = useAsyncData(classesLoader)

  const avatarUrl = useMemo(() => {
    if (!profile?.avatar_url) return null
    return profile.avatar_url.startsWith('http')
      ? profile.avatar_url
      : getAvatarPublicUrl(profile.avatar_url)
  }, [profile])

  const initials = useMemo(() => {
    if (!profile) return ''
    return profile.full_name
      .split(' ')
      .filter(Boolean)
      .slice(-2)
      .map((w) => w[0])
      .join('')
      .toUpperCase()
  }, [profile])

  if (loading) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        <Skeleton className="h-32" />
        <Skeleton className="h-48" />
      </div>
    )
  }

  if (error) return <ErrorState message={error} />

  if (!profile) {
    return (
      <div className="mx-auto max-w-md text-center">
        <p className="text-muted-warm">Không tìm thấy người dùng này.</p>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <button
        onClick={() => navigate(-1)}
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
                AVATAR_BG[profile.role],
              )}
            >
              {initials || <User className="size-10" strokeWidth={1.75} />}
            </div>
          )}

          {profile.note && (
            <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 max-w-[180px] truncate rounded-full bg-white px-3 py-1 text-xs font-medium text-ink shadow-md border border-border-warm">
              {profile.note}
            </div>
          )}
        </div>

        <div className="mt-2 text-center">
          <h1 className="text-xl font-bold text-ink">{profile.full_name}</h1>
          <p className="text-sm text-muted-warm">{ROLE_LABELS[profile.role]}</p>
        </div>
      </div>

      <div className="rounded-[2rem] border border-border-warm bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
        <h2 className="mb-3 text-sm font-bold text-ink">Thông tin</h2>
        <dl className="space-y-3 text-sm">
          <Row label="Họ tên" value={profile.full_name} />
          <Row label="Vai trò" value={ROLE_LABELS[profile.role]} />
          {profile.student_code && <Row label="Mã học sinh" value={profile.student_code} />}
        </dl>
      </div>

      {commonClasses && commonClasses.length > 0 && (
        <div className="rounded-[2rem] border border-border-warm bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
            <GraduationCap className="size-4" strokeWidth={1.75} />
            Lớp chung
          </h2>
          <ul className="space-y-2">
            {commonClasses.map((c) => (
              <li key={c.id}>
                <button
                  onClick={() => navigate(`/${myRole === 'teacher' ? 'teacher' : 'student'}/classes/${c.id}`)}
                  className="w-full rounded-xl border border-border-warm px-3 py-2 text-left text-sm font-medium text-ink hover:bg-kem/50"
                >
                  {c.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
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
