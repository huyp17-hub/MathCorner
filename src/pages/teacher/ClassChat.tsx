import { ChatPanel } from '../../components/ChatPanel'
import { useAuth } from '../../hooks/useAuth'
import { useClassContext } from '../../hooks/useClassContext'

export default function ClassChat() {
  const { cls } = useClassContext()
  const { user } = useAuth()
  if (!user) return null

  return (
    <section aria-labelledby="chat-title">
      <h2 id="chat-title" className="mb-3 text-lg font-bold text-ink">
        Nhắn tin trong lớp
      </h2>
      <ChatPanel classId={cls.id} userId={user.id} userRole="teacher" />
    </section>
  )
}
