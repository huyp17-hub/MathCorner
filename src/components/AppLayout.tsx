import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../hooks/useAuth'
import { useGiaoDienTet } from '../hooks/useGiaoDienTet'
import { getAvatarPublicUrl } from '../lib/api/profile'
import { displayAccount, isManagedAccount } from '../lib/auth'
import { cn } from '../lib/cn'
import { ROLE_LABELS, type Role } from '../lib/types'
import { isDemoMode } from '../lib/supabase'
import { DemoBanner } from './Demo'
import { NenTrangTri } from './NenTrangTri'
import { DaiDauTrang } from './DaiDauTrang'
import { Logo } from './Logo'
import { BIEU_TUONG_TET } from './tet/BieuTuongTet'
import { TrangTriTet } from './tet/TrangTriTet'
import { ProfileEditDialog } from './ProfileEditDialog'
import { SectionSpinner } from './ui'
import {
  Home,
  BookOpen,
  ClipboardCheck,
  GraduationCap,
  LogOut,
  ChevronDown,
  Pencil,
  User,
} from 'lucide-react'
import type { ReactNode } from 'react'

interface NavItem {
  to: string
  label: string
  icon: ReactNode
  iconTet: ReactNode
  end?: boolean
}

const NAV_ITEMS: Record<Role, NavItem[]> = {
  teacher: [
    { to: '/teacher', label: 'Tổng quan', icon: <Home className="size-5" />, iconTet: BIEU_TUONG_TET.nha, end: true },
    { to: '/teacher/classes', label: 'Lớp học', icon: <GraduationCap className="size-5" />, iconTet: BIEU_TUONG_TET.den },
  ],
  student: [
    { to: '/student', label: 'Tổng quan', icon: <Home className="size-5" />, iconTet: BIEU_TUONG_TET.nha, end: true },
    { to: '/student/assignments', label: 'Bài tập', icon: <BookOpen className="size-5" />, iconTet: BIEU_TUONG_TET.bai },
    { to: '/student/attendance', label: 'Điểm danh', icon: <ClipboardCheck className="size-5" />, iconTet: BIEU_TUONG_TET.lich },
    { to: '/student/classes', label: 'Lớp của em', icon: <GraduationCap className="size-5" />, iconTet: BIEU_TUONG_TET.den },
  ],
  parent: [
    { to: '/parent', label: 'Tổng quan', icon: <Home className="size-5" />, iconTet: BIEU_TUONG_TET.nha, end: true },
    { to: '/parent/assignments', label: 'Bài tập', icon: <BookOpen className="size-5" />, iconTet: BIEU_TUONG_TET.bai },
    { to: '/parent/attendance', label: 'Điểm danh', icon: <ClipboardCheck className="size-5" />, iconTet: BIEU_TUONG_TET.lich },
  ],
}

const ACTIVE_BG: Record<Role, string> = {
  student: 'bg-coral-mist text-ink',
  teacher: 'bg-sage text-ink',
  parent: 'bg-lavender text-ink',
}

function Avatar({ name, role, src, size = 9 }: { name: string; role: Role; src?: string | null; size?: number }) {
  const initial = name.charAt(0).toUpperCase() || '?'
  const bgColors: Record<Role, string> = {
    student: 'bg-peach',
    teacher: 'bg-sage',
    parent: 'bg-lavender',
  }
  const sizeClass = size === 9 ? 'size-9' : 'size-10'

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={cn(sizeClass, 'rounded-full border-2 border-white object-cover')}
      />
    )
  }

  return (
    <span
      className={cn(
        'grid place-items-center rounded-full border-2 border-white text-sm font-bold text-ink',
        sizeClass,
        bgColors[role],
      )}
      aria-hidden="true"
    >
      {initial}
    </span>
  )
}

function useAvatarSrc() {
  const { profile, user } = useAuth()
  if (profile?.avatar_url) return getAvatarPublicUrl(profile.avatar_url) + '?t=' + Date.parse(profile.created_at)
  return user?.user_metadata?.avatar_url ?? null
}

function UserMenu({ role, tet }: { role: Role; tet: boolean }) {
  const { displayName, user, signOut } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const avatarSrc = useAvatarSrc()

  const email = user?.email ?? null
  const accountLabel = isManagedAccount(email) ? displayAccount(email) : email

  const close = useCallback(() => setOpen(false), [])

  useEffect(() => {
    if (!open) return
    const onClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close()
    }
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('mousedown', onClickOutside)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onClickOutside)
      document.removeEventListener('keydown', onEsc)
    }
  }, [open, close])

  const handleSignOut = async () => {
    close()
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <>
      <div ref={ref} className="relative">
        <button
          onClick={() => setOpen((v) => !v)}
          className={cn(
            'flex items-center gap-2 rounded-full p-1 pr-2 transition-colors',
            tet ? 'hover:bg-[#B12F2A]' : 'hover:bg-secondary',
            open && (tet ? 'bg-[#B12F2A]' : 'bg-secondary'),
          )}
          aria-expanded={open}
          aria-haspopup="true"
          aria-label="Menu tài khoản"
        >
          <Avatar name={displayName} role={role} src={avatarSrc} />
          <ChevronDown className={cn('size-4 transition-transform', tet ? 'text-[#FFE3CF]' : 'text-muted-warm', open && 'rotate-180')} />
        </button>

        {open && (
          <div className="absolute right-0 top-full mt-2 w-64 z-10 origin-top-right animate-in fade-in slide-in-from-top-2 rounded-2xl border border-border-warm bg-white p-1 shadow-lg">
            <div className="px-3 py-3">
              <div className="flex items-center gap-3">
                <Avatar name={displayName} role={role} src={avatarSrc} size={10} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{displayName}</p>
                  <p className="truncate text-xs text-muted-warm">{ROLE_LABELS[role]}</p>
                </div>
              </div>
              {accountLabel && (
                <p className="mt-2 truncate rounded-xl bg-secondary px-3 py-1.5 text-xs text-muted-warm">
                  {accountLabel}
                </p>
              )}
            </div>

            <div className="mx-2 h-px bg-border-warm" />

            <div className="py-1">
              <Link
                to={`/${role}/profile`}
                onClick={close}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink transition-colors hover:bg-secondary"
              >
                <User className="size-4" />
                Xem hồ sơ
              </Link>
              <button
                onClick={() => { close(); setEditOpen(true) }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink transition-colors hover:bg-secondary"
              >
                <Pencil className="size-4" />
                Chỉnh sửa nhanh
              </button>
              <button
                onClick={handleSignOut}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-status-danger transition-colors hover:bg-status-danger-bg/50"
              >
                <LogOut className="size-4" />
                Đăng xuất
              </button>
            </div>
          </div>
        )}
      </div>

      <ProfileEditDialog open={editOpen} onClose={() => setEditOpen(false)} />
    </>
  )
}

export function AppLayout({ role }: { role: Role }) {
  const items = NAV_ITEMS[role]
  const { pathname } = useLocation()
  // Trang làm bài giữ giao diện thường để học sinh tập trung
  const tet = useGiaoDienTet(pathname.includes('/quiz/'))
  const trangChu = pathname.replace(/\/$/, '') === `/${role}`

  return (
    <div className={cn('relative flex min-h-dvh flex-col', tet && trangChu && 'tet-nha')}>
      {tet ? (
        <NenTrangTri kieu="tron" />
      ) : (
        <>
          <NenTrangTri kieu="hong" />
          <DaiDauTrang role={role} />
        </>
      )}

      {isDemoMode && <DemoBanner />}

      {/* ── Desktop header ── */}
      <header
        className={cn(
          'sticky top-0 z-20',
          tet ? 'tet-header' : 'border-b border-border-soft bg-[rgba(253,252,248,.85)] backdrop-blur-lg',
        )}
      >
        <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-6 px-6 lg:px-8">
          <Link to={`/${role}`} className={cn('flex shrink-0 items-center gap-2.5 font-extrabold', !tet && 'text-ink')} aria-label="Little Math Corner">
            <Logo tet={tet} className="size-9" />
            <span className="hidden text-base sm:inline">
              Little Math <span className={tet ? 'text-[#F7C948]' : 'text-[#C9473C]'}>Corner</span>
            </span>
          </Link>

          {/* Desktop nav — pill items */}
          <nav className="hidden flex-1 items-center gap-1 md:flex" aria-label="Menu chính">
            {items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors',
                    tet
                      ? cn('tet-muc', isActive && 'active')
                      : isActive ? ACTIVE_BG[role] : 'text-muted-warm hover:bg-secondary hover:text-ink',
                  )
                }
              >
                {tet ? item.iconTet : item.icon}
                {item.label}
              </NavLink>
            ))}
          </nav>

          {tet && (
            <p className="tet-chuc hidden items-center gap-2 min-[1181px]:flex">
              <img src="/tet/hoa-mai.svg" alt="" className="size-5" />
              Chúc mừng năm mới
            </p>
          )}

          <div className="ml-auto">
            <UserMenu role={role} tet={tet} />
          </div>
        </div>
      </header>

      {/* Khung cao 0 để phần trang trí luôn bắt đầu ngay dưới header */}
      {tet && trangChu && (
        <div className="relative">
          <TrangTriTet className={role === 'student' ? '' : 'ngan'} />
        </div>
      )}

      {/* ── Main content ── */}
      <main className="relative z-[1] mx-auto w-full max-w-[1200px] flex-1 px-6 pt-10 pb-24 md:pb-16 lg:px-8">
        <Suspense fallback={<SectionSpinner />}>
          <Outlet />
        </Suspense>
      </main>

      {/* ── Mobile bottom nav (pill floating) ── */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex justify-center pb-3 pt-1 md:hidden"
        aria-label="Menu chính"
      >
        <div className={cn('flex gap-1 rounded-full p-1.5 shadow-lg', tet ? 'bg-[#FFFAF2]' : 'bg-white/70 backdrop-blur-xl')}>
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors',
                  isActive ? cn(ACTIVE_BG[role], 'tet-noi') : 'text-muted-warm',
                )
              }
            >
              {tet ? item.iconTet : item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
