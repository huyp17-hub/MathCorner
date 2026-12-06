import type { Session, User } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'
import type { Profile, Role } from '../lib/types'

export interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  /** Vai trò hiện tại (lấy từ bảng profiles). */
  role: Role | null
  /** Tên hiển thị */
  displayName: string
  /** true trong lúc đang khôi phục phiên đăng nhập khi mới mở app */
  loading: boolean
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
