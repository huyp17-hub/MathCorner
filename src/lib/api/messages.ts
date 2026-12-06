import { supabase } from '../supabase'

export interface MessageSender {
  full_name: string
  role: string
  avatar_url: string | null
}

export interface MessageReaction {
  reaction: string
  count: number
  reacted: boolean
}

export interface ClassMessage {
  id: string
  class_id: string
  sender_id: string
  content: string
  image_url: string | null
  reply_to: string | null
  pinned: boolean
  created_at: string
  sender?: MessageSender
  reactions: MessageReaction[]
}

async function enrichWithProfiles(
  rows: {
    id: string
    class_id: string
    sender_id: string
    content: string
    image_url: string | null
    reply_to: string | null
    pinned: boolean
    created_at: string
  }[],
  currentUserId: string,
): Promise<ClassMessage[]> {
  if (rows.length === 0) return []

  const senderIds = [...new Set(rows.map((r) => r.sender_id))]
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, full_name, role, avatar_url')
    .in('id', senderIds)

  const profileMap = new Map(
    (profiles ?? []).map((p) => [
      p.id,
      { full_name: p.full_name, role: p.role, avatar_url: p.avatar_url ?? null },
    ]),
  )

  const msgIds = rows.map((r) => r.id)
  const { data: allReactions } = await supabase
    .from('message_reactions')
    .select('message_id, user_id, reaction')
    .in('message_id', msgIds)

  const reactionMap = new Map<string, { reaction: string; user_id: string }[]>()
  for (const r of allReactions ?? []) {
    const list = reactionMap.get(r.message_id) ?? []
    list.push({ reaction: r.reaction, user_id: r.user_id })
    reactionMap.set(r.message_id, list)
  }

  return rows.map((r) => {
    const rawReactions = reactionMap.get(r.id) ?? []
    const grouped = new Map<string, { count: number; reacted: boolean }>()
    for (const rx of rawReactions) {
      const existing = grouped.get(rx.reaction) ?? { count: 0, reacted: false }
      existing.count++
      if (rx.user_id === currentUserId) existing.reacted = true
      grouped.set(rx.reaction, existing)
    }
    const reactions = Array.from(grouped.entries()).map(([reaction, data]) => ({
      reaction,
      ...data,
    }))

    return {
      ...r,
      sender: profileMap.get(r.sender_id),
      reactions,
    }
  })
}

export async function listMessages(
  classId: string,
  currentUserId: string,
  limit = 50,
): Promise<ClassMessage[]> {
  const { data, error } = await supabase
    .from('class_messages')
    .select('*')
    .eq('class_id', classId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return enrichWithProfiles(data ?? [], currentUserId)
}

export async function sendMessage(
  classId: string,
  senderId: string,
  content: string,
  replyTo?: string,
  imageUrl?: string,
): Promise<ClassMessage> {
  const { data, error } = await supabase
    .from('class_messages')
    .insert({
      class_id: classId,
      sender_id: senderId,
      content: content.trim(),
      reply_to: replyTo ?? null,
      image_url: imageUrl ?? null,
    })
    .select('*')
    .single()
  if (error) throw error
  const enriched = await enrichWithProfiles([data], senderId)
  return enriched[0]
}

export async function deleteMessage(id: string): Promise<void> {
  const { error } = await supabase.from('class_messages').delete().eq('id', id)
  if (error) throw error
}

export async function togglePin(id: string, pinned: boolean): Promise<void> {
  const { error } = await supabase.from('class_messages').update({ pinned }).eq('id', id)
  if (error) throw error
}

export async function toggleReaction(
  messageId: string,
  userId: string,
  reaction = 'heart',
): Promise<boolean> {
  const { data: existing } = await supabase
    .from('message_reactions')
    .select('message_id')
    .eq('message_id', messageId)
    .eq('user_id', userId)
    .eq('reaction', reaction)
    .maybeSingle()

  if (existing) {
    await supabase
      .from('message_reactions')
      .delete()
      .eq('message_id', messageId)
      .eq('user_id', userId)
      .eq('reaction', reaction)
    return false
  } else {
    await supabase
      .from('message_reactions')
      .insert({ message_id: messageId, user_id: userId, reaction })
    return true
  }
}

export async function uploadChatImage(userId: string, file: File): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
  const name = `${userId}/${Date.now()}.${ext}`

  const { error } = await supabase.storage
    .from('chat-images')
    .upload(name, file, { contentType: file.type })
  if (error) throw error

  const { data } = supabase.storage.from('chat-images').getPublicUrl(name)
  return data.publicUrl
}

export function subscribeMessages(
  classId: string,
  onInsert: (msg: ClassMessage) => void,
  onDelete: (id: string) => void,
) {
  const channel = supabase
    .channel(`class-messages-${classId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'class_messages',
        filter: `class_id=eq.${classId}`,
      },
      async (payload) => {
        const row = payload.new as Record<string, unknown>
        const { data: profile } = await supabase
          .from('profiles')
          .select('full_name, role, avatar_url')
          .eq('id', row.sender_id as string)
          .single()
        onInsert({
          id: row.id as string,
          class_id: row.class_id as string,
          sender_id: row.sender_id as string,
          content: row.content as string,
          image_url: (row.image_url as string) ?? null,
          reply_to: (row.reply_to as string) ?? null,
          pinned: (row.pinned as boolean) ?? false,
          created_at: row.created_at as string,
          sender: profile
            ? { full_name: profile.full_name, role: profile.role, avatar_url: profile.avatar_url ?? null }
            : { full_name: 'Ẩn danh', role: 'student', avatar_url: null },
          reactions: [],
        })
      },
    )
    .on(
      'postgres_changes',
      {
        event: 'DELETE',
        schema: 'public',
        table: 'class_messages',
        filter: `class_id=eq.${classId}`,
      },
      (payload) => {
        onDelete((payload.old as Record<string, unknown>).id as string)
      },
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}
