import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import 'dayjs/locale/vi'
import {
  Heart,
  ImagePlus,
  MessageCircle,
  Pin,
  Reply,
  Send,
  Trash2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { cn } from '../lib/cn'
import {
  deleteMessage,
  listMessages,
  sendMessage,
  subscribeMessages,
  togglePin,
  toggleReaction,
  uploadChatImage,
  type ClassMessage,
} from '../lib/api/messages'
import { getAvatarPublicUrl } from '../lib/api/profile'

dayjs.extend(relativeTime)
dayjs.locale('vi')

interface ChatPanelProps {
  classId: string
  userId: string
  userRole: 'teacher' | 'student'
}

export function ChatPanel({ classId, userId, userRole }: ChatPanelProps) {
  const [messages, setMessages] = useState<ClassMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [replyTo, setReplyTo] = useState<ClassMessage | null>(null)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    let cancelled = false
    listMessages(classId, userId)
      .then((data) => {
        if (cancelled) return
        setMessages(data.reverse())
        setLoading(false)
        setTimeout(scrollToBottom, 100)
      })
      .catch(() => {
        if (cancelled) return
        setError('Không tải được tin nhắn.')
        setLoading(false)
      })

    const unsub = subscribeMessages(
      classId,
      (msg) => {
        setMessages((prev) => [...prev, msg])
        setTimeout(scrollToBottom, 100)
      },
      (id) => {
        setMessages((prev) => prev.filter((m) => m.id !== id))
      },
    )

    return () => {
      cancelled = true
      unsub()
    }
  }, [classId, userId, scrollToBottom])

  async function handleSend() {
    const trimmed = text.trim()
    if ((!trimmed && !imageFile) || sending) return
    setSending(true)
    setError(null)
    try {
      let imgUrl: string | undefined
      if (imageFile) {
        imgUrl = await uploadChatImage(userId, imageFile)
      }
      await sendMessage(classId, userId, trimmed || (imgUrl ? '📷 Ảnh' : ''), replyTo?.id, imgUrl)
      setText('')
      setReplyTo(null)
      setImageFile(null)
      setImagePreview(null)
      if (textareaRef.current) textareaRef.current.style.height = 'auto'
    } catch {
      setError('Không gửi được. Thử lại nhé.')
    } finally {
      setSending(false)
    }
  }

  async function handleDelete(msgId: string) {
    try {
      await deleteMessage(msgId)
      setMessages((prev) => prev.filter((m) => m.id !== msgId))
    } catch {
      setError('Không xoá được tin nhắn.')
    }
  }

  async function handleTogglePin(msg: ClassMessage) {
    try {
      await togglePin(msg.id, !msg.pinned)
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, pinned: !m.pinned } : m)),
      )
    } catch {
      setError('Không ghim được.')
    }
  }

  async function handleToggleHeart(msg: ClassMessage) {
    try {
      const added = await toggleReaction(msg.id, userId)
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== msg.id) return m
          const heartIdx = m.reactions.findIndex((r) => r.reaction === 'heart')
          const newReactions = [...m.reactions]
          if (heartIdx >= 0) {
            const old = newReactions[heartIdx]
            const newCount = added ? old.count + 1 : old.count - 1
            if (newCount <= 0) {
              newReactions.splice(heartIdx, 1)
            } else {
              newReactions[heartIdx] = { ...old, count: newCount, reacted: added }
            }
          } else if (added) {
            newReactions.push({ reaction: 'heart', count: 1, reacted: true })
          }
          return { ...m, reactions: newReactions }
        }),
      )
    } catch {
      setError('Không thả tim được.')
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSend()
    }
  }

  function autoResize(el: HTMLTextAreaElement) {
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 120) + 'px'
  }

  function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      setError('Ảnh không được lớn hơn 5 MB.')
      return
    }
    setImageFile(file)
    setImagePreview(URL.createObjectURL(file))
    setError(null)
  }

  function clearImage() {
    setImageFile(null)
    if (imagePreview) URL.revokeObjectURL(imagePreview)
    setImagePreview(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  function getAvatarSrc(sender?: { avatar_url: string | null }) {
    if (!sender?.avatar_url) return null
    if (sender.avatar_url.startsWith('http')) return sender.avatar_url
    return getAvatarPublicUrl(sender.avatar_url)
  }

  const pinnedMessages = messages.filter((m) => m.pinned)

  if (loading) {
    return (
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-14 animate-pulse rounded-2xl bg-ink/[0.04]" />
        ))}
      </div>
    )
  }

  return (
    <div className="flex flex-col">
      {error && (
        <p className="mb-3 rounded-2xl bg-[#FDE7E4] px-4 py-2.5 text-sm font-medium text-[#B3261E]">
          {error}
          <button onClick={() => setError(null)} className="ml-2 font-bold">×</button>
        </p>
      )}

      {pinnedMessages.length > 0 && (
        <div className="mb-3 space-y-1.5">
          {pinnedMessages.map((m) => (
            <div
              key={m.id}
              className="flex items-start gap-2 rounded-xl border border-[#FFF3D6] bg-[#FFF3D6] px-3 py-2"
            >
              <Pin className="mt-0.5 size-4 shrink-0 text-[#8A5A00]" strokeWidth={1.75} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#8A5A00]">
                  {m.sender?.full_name ?? 'Ẩn danh'}
                </p>
                <p className="text-sm text-ink line-clamp-2">{m.content}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-[2rem] border border-border bg-white shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
        <div className="max-h-[28rem] min-h-[16rem] overflow-y-auto px-4 py-3">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <MessageCircle className="size-10 text-muted-warm/40" strokeWidth={1.5} />
              <p className="mt-2 font-semibold text-ink">Chưa có tin nhắn nào.</p>
              <p className="mt-1 text-sm text-muted-warm">Hãy gửi thông báo đầu tiên!</p>
            </div>
          ) : (
            <div className="space-y-3">
              {messages.map((msg) => {
                const isMine = msg.sender_id === userId
                const isTeacher = msg.sender?.role === 'teacher'
                const repliedMsg = msg.reply_to
                  ? messages.find((m) => m.id === msg.reply_to)
                  : null
                const avatarSrc = getAvatarSrc(msg.sender)
                const heartReaction = msg.reactions.find((r) => r.reaction === 'heart')

                return (
                  <div
                    key={msg.id}
                    className={cn('group flex gap-2', isMine ? 'flex-row-reverse' : 'flex-row')}
                  >
                    {avatarSrc ? (
                      <img
                        src={avatarSrc}
                        alt={msg.sender?.full_name ?? ''}
                        className="size-8 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div
                        className={cn(
                          'grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold text-ink',
                          isTeacher ? 'bg-sage' : 'bg-peach',
                        )}
                      >
                        {(msg.sender?.full_name ?? '?')[0].toUpperCase()}
                      </div>
                    )}

                    <div className="max-w-[75%]">
                      <div
                        className={cn(
                          'rounded-2xl px-3.5 py-2',
                          isMine ? 'bg-coral-mist text-ink' : 'bg-ink/[0.04] text-ink',
                          msg.pinned && 'ring-2 ring-[#FFF3D6]',
                        )}
                      >
                        <div className="flex items-center gap-1.5">
                          {!isMine && msg.sender_id ? (
                            <Link to={`/${userRole}/profile/${msg.sender_id}`} className="text-xs font-bold hover:text-coral-dark hover:underline">
                              {msg.sender?.full_name ?? 'Ẩn danh'}
                            </Link>
                          ) : (
                            <span className="text-xs font-bold">
                              {msg.sender?.full_name ?? 'Ẩn danh'}
                            </span>
                          )}
                          {isTeacher && (
                            <span className="rounded-full bg-sage px-1.5 py-0.5 text-[10px] font-bold leading-none text-ink">
                              GV
                            </span>
                          )}
                        </div>

                        {repliedMsg && (
                          <div className="mt-1 rounded-lg border-l-2 border-muted-warm/30 bg-ink/[0.04] px-2 py-1 text-xs text-muted-warm">
                            <span className="font-semibold">{repliedMsg.sender?.full_name}:</span>{' '}
                            <span className="line-clamp-1">{repliedMsg.content}</span>
                          </div>
                        )}

                        {msg.image_url && (
                          <img
                            src={msg.image_url}
                            alt="Ảnh đính kèm"
                            className="mt-1.5 max-h-60 rounded-xl object-contain"
                            loading="lazy"
                          />
                        )}

                        <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">
                          {msg.content}
                        </p>

                        <p className="mt-1 text-[10px] text-muted-warm">
                          {dayjs(msg.created_at).fromNow()}
                        </p>
                      </div>

                      {heartReaction && heartReaction.count > 0 && (
                        <button
                          onClick={() => handleToggleHeart(msg)}
                          className={cn(
                            '-mt-2 ml-2 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors',
                            heartReaction.reacted
                              ? 'border-red-200 bg-red-50 text-red-500'
                              : 'border-border bg-white text-muted-warm hover:border-red-200',
                          )}
                        >
                          <Heart
                            className="size-3"
                            strokeWidth={1.75}
                            fill={heartReaction.reacted ? 'currentColor' : 'none'}
                          />
                          {heartReaction.count}
                        </button>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-col gap-0.5 self-center transition-opacity md:opacity-0 md:group-hover:opacity-100">
                      <button
                        onClick={() => handleToggleHeart(msg)}
                        className="rounded-lg p-1 hover:bg-red-50"
                        title="Thả tim"
                      >
                        <Heart
                          className={cn(
                            'size-3.5',
                            heartReaction?.reacted ? 'fill-red-500 text-red-500' : 'text-muted-warm',
                          )}
                          strokeWidth={1.75}
                        />
                      </button>
                      <button
                        onClick={() => setReplyTo(msg)}
                        className="rounded-lg p-1 hover:bg-ink/[0.06]"
                        title="Trả lời"
                      >
                        <Reply className="size-3.5 text-muted-warm" strokeWidth={1.75} />
                      </button>
                      {userRole === 'teacher' && (
                        <button
                          onClick={() => handleTogglePin(msg)}
                          className="rounded-lg p-1 hover:bg-ink/[0.06]"
                          title={msg.pinned ? 'Bỏ ghim' : 'Ghim'}
                        >
                          <Pin
                            className={cn(
                              'size-3.5',
                              msg.pinned ? 'text-[#8A5A00]' : 'text-muted-warm',
                            )}
                            strokeWidth={1.75}
                          />
                        </button>
                      )}
                      {(isMine || userRole === 'teacher') && (
                        <button
                          onClick={() => handleDelete(msg.id)}
                          className="rounded-lg p-1 hover:bg-[#FDE7E4]"
                          title="Xoá"
                        >
                          <Trash2 className="size-3.5 text-muted-warm" strokeWidth={1.75} />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
              <div ref={bottomRef} />
            </div>
          )}
        </div>
      </div>

      {replyTo && (
        <div className="mt-2 flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2">
          <Reply className="size-4 shrink-0 text-muted-warm" strokeWidth={1.75} />
          <div className="min-w-0 flex-1 text-xs text-muted-warm">
            Trả lời <span className="font-bold">{replyTo.sender?.full_name}</span>:{' '}
            <span className="line-clamp-1">{replyTo.content}</span>
          </div>
          <button onClick={() => setReplyTo(null)} className="shrink-0">
            <X className="size-4 text-muted-warm" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {imagePreview && (
        <div className="mt-2 flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2">
          <img src={imagePreview} alt="Xem trước" className="size-16 rounded-lg object-cover" />
          <span className="flex-1 text-xs text-muted-warm">{imageFile?.name}</span>
          <button onClick={clearImage} className="shrink-0">
            <X className="size-4 text-muted-warm" strokeWidth={1.75} />
          </button>
        </div>
      )}

      <div className="mt-2 flex items-end gap-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="shrink-0 rounded-full p-2.5 text-muted-warm transition-colors hover:bg-ink/[0.06] hover:text-ink"
          title="Gửi ảnh"
        >
          <ImagePlus className="size-5" strokeWidth={1.75} />
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={handleImageSelect}
        />
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            autoResize(e.target)
          }}
          onKeyDown={handleKeyDown}
          placeholder="Nhập tin nhắn…"
          rows={1}
          className="flex-1 resize-none rounded-2xl border border-border bg-white px-4 py-2.5 text-sm text-ink outline-none transition-colors placeholder:text-muted-warm focus:border-coral"
        />
        <button
          onClick={handleSend}
          disabled={(!text.trim() && !imageFile) || sending}
          className="shrink-0 rounded-full bg-coral p-2.5 text-ink transition-transform hover:scale-105 active:scale-95 disabled:opacity-40"
          title="Gửi"
        >
          <Send className="size-5" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  )
}
