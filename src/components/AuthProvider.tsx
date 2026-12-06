import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { consumePendingRole } from '../lib/auth'
import { AuthContext, type AuthContextValue } from '../hooks/useAuth'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { PROFILE_COLUMNS, isRole, type Profile } from '../lib/types'

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', userId)
    .maybeSingle()
  if (error) {
    console.error('Không tải được hồ sơ người dùng', error)
    return null
  }
  const profile = data as Profile | null
  return profile && isRole(profile.role) ? profile : null
}

async function applyPendingRole(profile: Profile): Promise<Profile> {
  const pendingRole = consumePendingRole()
  if (!pendingRole || !isRole(pendingRole) || pendingRole === profile.role) return profile
  const { error } = await supabase.rpc('set_initial_role', { p_role: pendingRole })
  if (error) {
    console.error('Không cập nhật được vai trò', error)
    return profile
  }
  return { ...profile, role: pendingRole }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)

  useEffect(() => {
    if (!isSupabaseConfigured) return

    let active = true

    const apply = async (next: Session | null) => {
      let nextProfile = next ? await fetchProfile(next.user.id) : null
      if (!active) return
      if (nextProfile) nextProfile = await applyPendingRole(nextProfile)
      if (!active) return
      setSession(next)
      setProfile(nextProfile)
      setLoading(false)
    }

    supabase.auth.getSession().then(({ data }) => apply(data.session))

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      // Không await trực tiếp trong callback để tránh deadlock của supabase-js.
      setTimeout(() => apply(next), 0)
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setSession(null)
    setProfile(null)
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!session) return
    setProfile(await fetchProfile(session.user.id))
  }, [session])

  const value = useMemo<AuthContextValue>(() => {
    const user = session?.user ?? null
    return {
      session,
      user,
      profile,
      // Vai trò CHỈ lấy từ bảng profiles (user_metadata do client tự sửa được).
      role: profile?.role ?? null,
      displayName: profile?.full_name || user?.email || '',
      loading,
      signOut,
      refreshProfile,
    }
  }, [session, profile, loading, signOut, refreshProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
