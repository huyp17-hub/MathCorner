import { createClient } from '@supabase/supabase-js'
import { createDemoClient } from '../demo/client'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
const configured = Boolean(url && anonKey)

/**
 * Chế độ demo: dữ liệu giả trong trình duyệt, không cần Supabase.
 * Bật khi chạy dev mà chưa có .env.local, hoặc đặt VITE_DEMO=1.
 */
export const isDemoMode = import.meta.env.VITE_DEMO === '1' || (import.meta.env.DEV && !configured)

/** true khi app gọi được backend (Supabase thật hoặc demo) */
export const isSupabaseConfigured = configured || isDemoMode

// Chỉ dùng anon key ở frontend. KHÔNG BAO GIỜ đưa service_role key vào đây.
export const supabase = isDemoMode
  ? createDemoClient()
  : createClient(url || 'http://localhost:54321', anonKey || 'missing-anon-key', {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
