import { supabase } from '../supabase'

const BUCKET = 'question-media'
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string

export function questionMediaPublicUrl(storagePath: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${storagePath}`
}

async function readImageDimensions(file: File): Promise<{ w: number; h: number } | null> {
  try {
    if (typeof createImageBitmap === 'function') {
      const bmp = await createImageBitmap(file)
      const { width: w, height: h } = bmp
      bmp.close()
      return { w, h }
    }
    return await new Promise((resolve) => {
      const img = new Image()
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight })
      img.onerror = () => resolve(null)
      img.src = URL.createObjectURL(file)
    })
  } catch {
    return null
  }
}

export async function uploadQuestionImage(teacherId: string, file: File): Promise<string> {
  const ts = Date.now()
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const path = `${teacherId}/${ts}_${safe}`

  const [, dims] = await Promise.all([
    supabase.storage.from(BUCKET).upload(path, file, {
      cacheControl: '31536000',
      upsert: false,
    }).then(({ error }) => { if (error) throw error }),
    readImageDimensions(file),
  ])

  const url = questionMediaPublicUrl(path)
  return dims ? `${url}#w=${dims.w}&h=${dims.h}` : url
}

export async function deleteQuestionImage(publicUrl: string): Promise<void> {
  const prefix = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/`
  if (!publicUrl.startsWith(prefix)) return
  const path = publicUrl.slice(prefix.length)
  const { error } = await supabase.storage.from(BUCKET).remove([path])
  if (error) throw error
}
