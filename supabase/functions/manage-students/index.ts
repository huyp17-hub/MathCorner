// Edge Function: giáo viên tạo tài khoản học sinh hàng loạt / đặt lại mật khẩu.
// Chạy trên Supabase với SUPABASE_SERVICE_ROLE_KEY (biến môi trường có sẵn trên server).
// KHÔNG BAO GIỜ đưa service_role key vào frontend.
//
// Deploy:  npx supabase functions deploy manage-students
//
// Body:
//   { action: 'create', class_id, students: [{ full_name, student_code?, email? }] }
//   { action: 'reset_password', class_id, student_id }
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'

/** Tài khoản học sinh không có email thật dùng tên đăng nhập + domain này. Phải khớp src/lib/auth.ts */
const STUDENT_LOGIN_DOMAIN = 'hocsinh.local'
const MAX_STUDENTS_PER_REQUEST = 100
const READABLE = 'abcdefghjkmnpqrstuvwxyz23456789' // bỏ i, l, o, 0, 1 cho dễ đọc
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function randomString(len: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(len))
  // 31 ký tự → lệch rất nhỏ, chấp nhận được cho mật khẩu tạm
  return Array.from(bytes, (b) => READABLE[b % READABLE.length]).join('')
}

interface StudentInput {
  full_name?: unknown
  student_code?: unknown
  email?: unknown
}

type ResultStatus = 'created' | 'existing' | 'error'

interface StudentResult {
  full_name: string
  student_code: string | null
  /** Email hoặc tên đăng nhập để học sinh đăng nhập */
  login: string | null
  /** Chỉ có khi vừa tạo tài khoản mới */
  password: string | null
  status: ResultStatus
  /** Mã lỗi để frontend dịch sang tiếng Việt */
  error?: 'invalid_name' | 'invalid_email' | 'email_taken_not_student' | 'create_failed'
}

function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim().replace(/\s+/g, ' ')
  return t ? t.slice(0, max) : null
}

async function addToClass(admin: SupabaseClient, classId: string, studentId: string) {
  const { error } = await admin
    .from('class_members')
    .upsert({ class_id: classId, student_id: studentId }, { onConflict: 'class_id,student_id', ignoreDuplicates: true })
  if (error) throw error
}

async function createOne(admin: SupabaseClient, classId: string, input: StudentInput): Promise<StudentResult> {
  const fullName = cleanText(input.full_name, 100)
  const studentCode = cleanText(input.student_code, 30)
  const email = cleanText(input.email, 254)?.toLowerCase() ?? null
  const base = { full_name: fullName ?? '', student_code: studentCode, login: null, password: null }

  if (!fullName) return { ...base, status: 'error', error: 'invalid_name' }
  if (email && !EMAIL_RE.test(email)) return { ...base, status: 'error', error: 'invalid_email' }

  const metadata = { full_name: fullName, role: 'student', student_code: studentCode }

  // Có email thật: tạo tài khoản bằng email đó; nếu email đã có tài khoản học sinh thì chỉ thêm vào lớp.
  if (email) {
    const password = randomString(8)
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: metadata,
    })
    if (data?.user) {
      await addToClass(admin, classId, data.user.id)
      return { ...base, login: email, password, status: 'created' }
    }
    const { data: existing } = await admin
      .from('profiles')
      .select('id, role')
      .eq('email', email)
      .maybeSingle()
    if (existing?.role === 'student') {
      await addToClass(admin, classId, existing.id)
      return { ...base, login: email, status: 'existing' }
    }
    if (existing) return { ...base, login: email, status: 'error', error: 'email_taken_not_student' }
    console.error('createUser failed', error)
    return { ...base, status: 'error', error: 'create_failed' }
  }

  // Không có email: sinh tên đăng nhập ngẫu nhiên, thử lại nếu trùng.
  for (let attempt = 0; attempt < 5; attempt++) {
    const username = `hs${randomString(6)}`
    const password = randomString(8)
    const { data, error } = await admin.auth.admin.createUser({
      email: `${username}@${STUDENT_LOGIN_DOMAIN}`,
      password,
      email_confirm: true,
      user_metadata: metadata,
    })
    if (data?.user) {
      await addToClass(admin, classId, data.user.id)
      return { ...base, login: username, password, status: 'created' }
    }
    if (!/already|exists|registered/i.test(error?.message ?? '')) {
      console.error('createUser failed', error)
      break
    }
  }
  return { ...base, status: 'error', error: 'create_failed' }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'unauthorized' }, 401)

    const url = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    // Xác thực người gọi bằng JWT của chính họ
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: userData } = await userClient.auth.getUser()
    const caller = userData?.user
    if (!caller) return json({ error: 'unauthorized' }, 401)

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const body = await req.json().catch(() => null)
    const classId = typeof body?.class_id === 'string' ? body.class_id : null
    if (!classId) return json({ error: 'bad_request' }, 400)

    // Người gọi phải là giáo viên của lớp (lớp chưa xoá)
    const { data: cls } = await admin
      .from('classes')
      .select('id, teacher_id, deleted_at')
      .eq('id', classId)
      .maybeSingle()
    if (!cls || cls.teacher_id !== caller.id || cls.deleted_at) {
      return json({ error: 'forbidden' }, 403)
    }

    if (body.action === 'create') {
      const students: StudentInput[] = Array.isArray(body.students) ? body.students : []
      if (students.length === 0) return json({ error: 'bad_request' }, 400)
      if (students.length > MAX_STUDENTS_PER_REQUEST) return json({ error: 'too_many' }, 400)

      const results: StudentResult[] = []
      for (const s of students) {
        try {
          results.push(await createOne(admin, classId, s))
        } catch (e) {
          console.error('createOne failed', e)
          results.push({
            full_name: cleanText(s.full_name, 100) ?? '',
            student_code: cleanText(s.student_code, 30),
            login: null,
            password: null,
            status: 'error',
            error: 'create_failed',
          })
        }
      }
      return json({ results })
    }

    if (body.action === 'reset_password') {
      const studentId = typeof body.student_id === 'string' ? body.student_id : null
      if (!studentId) return json({ error: 'bad_request' }, 400)

      const { data: member } = await admin
        .from('class_members')
        .select('student_id, profiles!inner(email, role)')
        .eq('class_id', classId)
        .eq('student_id', studentId)
        .maybeSingle()
      const profile = (member as { profiles?: { email: string | null; role: string } } | null)?.profiles
      if (!member || profile?.role !== 'student') return json({ error: 'forbidden' }, 403)

      // Chỉ đặt lại mật khẩu cho tài khoản do giáo viên tạo (tên đăng nhập, không có email thật).
      // Tài khoản có email thật thuộc về học sinh, giáo viên không được chiếm quyền.
      if (!profile.email?.endsWith(`@${STUDENT_LOGIN_DOMAIN}`)) {
        return json({ error: 'not_managed_account' }, 400)
      }

      const password = randomString(8)
      const { error } = await admin.auth.admin.updateUserById(studentId, { password })
      if (error) {
        console.error('updateUserById failed', error)
        return json({ error: 'reset_failed' }, 500)
      }
      return json({ login: profile.email.split('@')[0], password })
    }

    return json({ error: 'bad_request' }, 400)
  } catch (e) {
    console.error('manage-students error', e)
    return json({ error: 'server_error' }, 500)
  }
})
