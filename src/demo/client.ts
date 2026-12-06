// Client giả lập supabase-js cho chế độ demo: auth + from() + rpc() + functions.invoke().
import type { SupabaseClient } from '@supabase/supabase-js'
import { randomCode, type Row } from './data'
import { currentUser, getDb, isTeacherOfClass, saveDb, setCurrentUserId } from './db'
import { DemoQuery } from './query'
import { demoRpc } from './rpc'

type AuthEvent = 'SIGNED_IN' | 'SIGNED_OUT' | 'INITIAL_SESSION'
type Listener = (event: AuthEvent, session: ReturnType<typeof makeSession>) => void
const listeners = new Set<Listener>()

function makeSession(p: Row | null) {
  if (!p) return null
  return {
    access_token: 'demo',
    token_type: 'bearer',
    user: { id: p.id as string, email: p.email as string, user_metadata: { full_name: p.full_name, role: p.role } },
  }
}

function emit(event: AuthEvent) {
  const s = makeSession(currentUser())
  for (const l of listeners) setTimeout(() => l(event, s), 0)
}

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms))

const auth = {
  async getSession() {
    return { data: { session: makeSession(currentUser()) }, error: null }
  },
  async getUser() {
    return { data: { user: makeSession(currentUser())?.user ?? null }, error: null }
  },
  onAuthStateChange(cb: Listener) {
    listeners.add(cb)
    return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } }
  },
  /** Demo: mọi mật khẩu đều được chấp nhận với tài khoản có sẵn */
  async signInWithPassword({ email }: { email: string; password: string }) {
    await delay()
    const p = getDb().profiles.find((x) => String(x.email).toLowerCase() === email.trim().toLowerCase())
    if (!p) return { data: { session: null, user: null }, error: { message: 'Invalid login credentials', status: 400 } }
    setCurrentUserId(p.id as string)
    emit('SIGNED_IN')
    return { data: { session: makeSession(p), user: makeSession(p)!.user }, error: null }
  },
  async signUp({ email, options }: { email: string; password: string; options?: { data?: Row } }) {
    await delay()
    const d = getDb()
    if (d.profiles.some((x) => String(x.email).toLowerCase() === email.toLowerCase()))
      return { data: { session: null, user: null }, error: { message: 'User already registered', status: 400 } }
    const meta = options?.data ?? {}
    const role = ['teacher', 'parent'].includes(String(meta.role)) ? meta.role : 'student'
    const p = {
      id: crypto.randomUUID(),
      full_name: meta.full_name || email.split('@')[0],
      role,
      email: email.toLowerCase(),
      student_code: null,
      phone: role === 'parent' ? (meta.phone ?? null) : null,
      parent_link_code: role === 'student' ? randomCode(8) : null,
      created_at: new Date().toISOString(),
    }
    d.profiles.push(p)
    saveDb()
    setCurrentUserId(p.id)
    emit('SIGNED_IN')
    return { data: { session: makeSession(p), user: makeSession(p)!.user }, error: null }
  },
  async signOut() {
    setCurrentUserId(null)
    emit('SIGNED_OUT')
    return { error: null }
  },
}

// ------------------------------------------------------------------ Edge Function manage-students

const READABLE = 'abcdefghjkmnpqrstuvwxyz23456789'
const rand = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => READABLE[b % READABLE.length]).join('')

async function invoke(name: string, { body }: { body: Row }) {
  await delay(500)
  if (name !== 'manage-students') return { data: null, error: { message: 'not found' } }
  const u = currentUser()
  const d = getDb()
  if (!u || !isTeacherOfClass(u.id as string, body.class_id)) return { data: null, error: { message: 'forbidden' } }

  const addMember = (studentId: unknown) => {
    if (!d.class_members.some((m) => m.class_id === body.class_id && m.student_id === studentId))
      d.class_members.push({ class_id: body.class_id, student_id: studentId, joined_at: new Date().toISOString() })
  }

  if (body.action === 'create') {
    const results = (body.students as Row[]).map((s) => {
      const email = (s.email as string | null)?.toLowerCase() || null
      const existing = email ? d.profiles.find((p) => p.email === email) : null
      if (existing) {
        if (existing.role !== 'student')
          return { full_name: s.full_name, student_code: s.student_code, login: email, password: null, status: 'error', error: 'email_taken_not_student' }
        addMember(existing.id)
        return { full_name: s.full_name, student_code: s.student_code, login: email, password: null, status: 'existing' }
      }
      const username = `hs${rand(6)}`
      const p = {
        id: crypto.randomUUID(),
        full_name: s.full_name,
        role: 'student',
        email: email ?? `${username}@hocsinh.local`,
        student_code: s.student_code ?? null,
        phone: null,
        parent_link_code: randomCode(8),
        created_at: new Date().toISOString(),
      }
      d.profiles.push(p)
      addMember(p.id)
      return { full_name: s.full_name, student_code: s.student_code, login: email ?? username, password: rand(8), status: 'created' }
    })
    saveDb()
    return { data: { results }, error: null }
  }

  if (body.action === 'reset_password') {
    const p = d.profiles.find((x) => x.id === body.student_id)
    if (!p || !String(p.email).endsWith('@hocsinh.local')) return { data: null, error: { message: 'not_managed_account' } }
    return { data: { login: String(p.email).split('@')[0], password: rand(8) }, error: null }
  }
  return { data: null, error: { message: 'bad_request' } }
}

export function createDemoClient(): SupabaseClient {
  const client = {
    auth,
    from: (table: string) => new DemoQuery(table),
    rpc: (name: string, args?: Row) => demoRpc(name, args),
    functions: { invoke },
  }
  return client as unknown as SupabaseClient
}
