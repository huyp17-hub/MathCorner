import { PROFILE_COLUMNS, type Profile } from '../types'
import { supabase } from '../supabase'

export function getAvatarPublicUrl(path: string): string {
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
}

export async function getPublicProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', userId)
    .maybeSingle()
  if (error) throw error
  return data as Profile | null
}

export async function getCommonClasses(userId: string): Promise<Array<{ id: string; name: string }>> {
  const me = (await supabase.auth.getUser()).data.user?.id
  if (!me) return []
  const { data, error } = await supabase
    .from('class_members')
    .select('class_id, classes!inner(id, name)')
    .eq('student_id', userId)
    .in('class_id',
      supabase.from('class_members').select('class_id').eq('student_id', me) as never,
    )
  if (error) throw error
  return (data as unknown as Array<{ classes: { id: string; name: string } }>)
    .map((r) => r.classes)
}

export async function updateNote(note: string | null): Promise<void> {
  const uid = (await supabase.auth.getUser()).data.user?.id
  if (!uid) throw new Error('Chưa đăng nhập')
  const { error } = await supabase.from('profiles').update({ note }).eq('id', uid)
  if (error) throw error
}

export async function uploadAvatar(userId: string, file: File): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
  const path = `${userId}/avatar.${ext}`

  const { error } = await supabase.storage
    .from('avatars')
    .upload(path, file, { upsert: true, contentType: file.type })
  if (error) throw error

  const { error: updateError } = await supabase
    .from('profiles')
    .update({ avatar_url: path })
    .eq('id', userId)
  if (updateError) throw updateError

  return path
}

export interface ProfileUpdate {
  full_name?: string
  date_of_birth?: string | null
  phone?: string | null
  student_code?: string | null
}

export async function updateProfile(userId: string, data: ProfileUpdate) {
  const { error } = await supabase.from('profiles').update(data).eq('id', userId)
  if (error) throw error
}
