import { supabase } from '../supabase'

export function getAvatarPublicUrl(path: string): string {
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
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
