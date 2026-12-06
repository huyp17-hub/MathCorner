import { supabase } from '../supabase'
import type { Lesson, LessonFile } from '../types'

const LESSON_COLUMNS = 'id, class_id, topic, title, description, position, published, created_at, updated_at'

function check<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw result.error
  return result.data
}

// ---------------------------------------------------------------- queries

export interface LessonWithFiles extends Lesson {
  files: LessonFile[]
}

export async function listClassLessons(classId: string): Promise<LessonWithFiles[]> {
  const result = await supabase
    .from('lessons')
    .select(`${LESSON_COLUMNS}, lesson_files(id, lesson_id, kind, storage_path, url, file_name, mime_type, size_bytes, position, created_at)`)
    .eq('class_id', classId)
    .order('topic')
    .order('position')
  if (result.error) {
    console.error('[listClassLessons] Supabase error:', result.error)
    throw result.error
  }
  const rows = result.data as unknown as Array<Lesson & { lesson_files: LessonFile[] }>
  return (rows ?? []).map(({ lesson_files, ...l }) => ({ ...l, files: lesson_files ?? [] }))
}

/** Danh sách chương (topic) đã có trong lớp (để gợi ý autocomplete). */
export async function listTopics(classId: string): Promise<string[]> {
  const rows = check(
    await supabase
      .from('lessons')
      .select('topic')
      .eq('class_id', classId)
      .order('topic'),
  ) as Array<{ topic: string }>
  return [...new Set(rows.map((r) => r.topic).filter(Boolean))]
}

// ---------------------------------------------------------------- mutations (giáo viên)

export interface LessonInput {
  topic: string
  title: string
  description: string | null
  position?: number
  published?: boolean
}

export async function createLesson(classId: string, input: LessonInput): Promise<Lesson> {
  return check(
    await supabase
      .from('lessons')
      .insert({ class_id: classId, ...input })
      .select(LESSON_COLUMNS)
      .single(),
  ) as Lesson
}

export async function updateLesson(lessonId: string, input: Partial<LessonInput>): Promise<Lesson> {
  return check(
    await supabase
      .from('lessons')
      .update(input)
      .eq('id', lessonId)
      .select(LESSON_COLUMNS)
      .single(),
  ) as Lesson
}

export async function deleteLesson(lessonId: string): Promise<void> {
  check(await supabase.from('lessons').delete().eq('id', lessonId))
}

export async function togglePublish(lessonId: string, published: boolean): Promise<Lesson> {
  return updateLesson(lessonId, { published })
}

// ---------------------------------------------------------------- files

export async function uploadLessonFile(
  classId: string,
  lessonId: string,
  file: File,
): Promise<LessonFile> {
  const path = `${classId}/${lessonId}/${Date.now()}_${file.name}`
  const { error: uploadError } = await supabase.storage
    .from('lesson-files')
    .upload(path, file)
  if (uploadError) throw uploadError

  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  const kind = ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext) ? 'image'
    : ['mp4', 'webm'].includes(ext) ? 'video'
    : ['mp3', 'ogg', 'wav'].includes(ext) ? 'audio'
    : 'file'

  return check(
    await supabase
      .from('lesson_files')
      .insert({
        lesson_id: lessonId,
        kind,
        storage_path: path,
        file_name: file.name,
        mime_type: file.type || null,
        size_bytes: file.size,
      })
      .select('id, lesson_id, kind, storage_path, url, file_name, mime_type, size_bytes, position, created_at')
      .single(),
  ) as LessonFile
}

export async function deleteLessonFile(fileId: string, storagePath: string): Promise<void> {
  await supabase.storage.from('lesson-files').remove([storagePath])
  check(await supabase.from('lesson_files').delete().eq('id', fileId))
}

export function getLessonFileUrl(storagePath: string): string {
  const { data } = supabase.storage.from('lesson-files').getPublicUrl(storagePath)
  return data.publicUrl
}

export async function getLessonFileSignedUrl(storagePath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from('lesson-files')
    .createSignedUrl(storagePath, 3600)
  if (error) throw error
  return data.signedUrl
}
