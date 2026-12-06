import { User } from 'lucide-react'
import { Link } from 'react-router'
import { getAvatarPublicUrl } from '../lib/api/profile'
import { cn } from '../lib/cn'
import type { Role } from '../lib/types'

const AVATAR_BG: Record<Role, string> = {
  student: 'bg-peach',
  teacher: 'bg-sage',
  parent: 'bg-lavender',
}

interface AvatarWithNoteProps {
  avatarUrl: string | null
  fullName: string
  role: Role
  note?: string | null
  size?: 'sm' | 'md'
  profileLink?: string
}

export function AvatarWithNote({ avatarUrl, fullName, role, note, size = 'sm', profileLink }: AvatarWithNoteProps) {
  const src = avatarUrl
    ? avatarUrl.startsWith('http') ? avatarUrl : getAvatarPublicUrl(avatarUrl)
    : null

  const initials = fullName
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

  const dim = size === 'sm' ? 'size-9' : 'size-12'
  const textSize = size === 'sm' ? 'text-xs' : 'text-base'

  const avatar = src ? (
    <img src={src} alt={fullName} className={cn(dim, 'rounded-full object-cover')} />
  ) : (
    <div className={cn(dim, 'grid place-items-center rounded-full font-bold text-ink', textSize, AVATAR_BG[role])}>
      {initials || <User className={size === 'sm' ? 'size-4' : 'size-5'} strokeWidth={1.75} />}
    </div>
  )

  const content = (
    <div className="relative shrink-0">
      {avatar}
      {note && (
        <div className={cn(
          'absolute left-1/2 -translate-x-1/2 max-w-[120px] truncate rounded-full bg-white px-1.5 py-0.5 text-[10px] font-medium text-ink shadow border border-border-warm leading-tight',
          size === 'sm' ? '-bottom-2' : '-bottom-2.5',
        )}>
          {note}
        </div>
      )}
    </div>
  )

  if (profileLink) {
    return <Link to={profileLink} className="shrink-0">{content}</Link>
  }

  return content
}
