import { isDemoMode, supabase } from './supabase'

/**
 * Tài khoản học sinh do giáo viên tạo không có email thật: đăng nhập bằng "tên đăng nhập",
 * được lưu trong Supabase Auth dưới dạng `<tên>@hocsinh.local`.
 * Phải khớp STUDENT_LOGIN_DOMAIN trong supabase/functions/manage-students/index.ts
 */
export const STUDENT_LOGIN_DOMAIN = 'hocsinh.local'

const PENDING_ROLE_KEY = 'google_signup_role'

export async function signInWithGoogle(pendingRole?: string) {
  if (isDemoMode) return { error: { message: 'Google login is not available in demo mode' } }
  if (pendingRole) localStorage.setItem(PENDING_ROLE_KEY, pendingRole)
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  })
  return { error }
}

export function consumePendingRole(): string | null {
  const role = localStorage.getItem(PENDING_ROLE_KEY)
  if (role) localStorage.removeItem(PENDING_ROLE_KEY)
  return role
}

/** Chuyển ô "Email hoặc tên đăng nhập" thành email để gửi cho Supabase Auth. */
export function toLoginEmail(identifier: string): string {
  const value = identifier.trim().toLowerCase()
  return value.includes('@') ? value : `${value}@${STUDENT_LOGIN_DOMAIN}`
}

/** Tài khoản do giáo viên tạo (đăng nhập bằng tên đăng nhập) */
export function isManagedAccount(email: string | null | undefined): boolean {
  return !!email && email.endsWith(`@${STUDENT_LOGIN_DOMAIN}`)
}

/** Hiển thị tài khoản: tên đăng nhập nếu là tài khoản do giáo viên tạo, ngược lại là email. */
export function displayAccount(email: string | null | undefined): string {
  if (!email) return ''
  return isManagedAccount(email) ? email.slice(0, -(STUDENT_LOGIN_DOMAIN.length + 1)) : email
}
