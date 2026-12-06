import type { ReactNode } from 'react'
import { isDemoMode, isSupabaseConfigured } from '../lib/supabase'
import { DemoQuickLogin } from './Demo'
import { Alert } from './ui'

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: ReactNode
}) {
  return (
    <div className="flex min-h-dvh items-start justify-center px-4 py-10 sm:items-center">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 grid size-12 place-items-center rounded-xl bg-coral text-lg font-bold text-ink">
            π
          </div>
          <h1 className="text-2xl font-bold text-ink">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted-warm">{subtitle}</p>}
        </div>

        <div className="space-y-4 rounded-[2rem] border border-border-warm bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)] sm:p-6">
          {isDemoMode && <DemoQuickLogin />}
          {!isSupabaseConfigured && (
            <Alert kind="info">
              Ứng dụng chưa được kết nối máy chủ. Hãy tạo file <code>.env.local</code> theo mẫu{' '}
              <code>.env.example</code> rồi chạy lại.
            </Alert>
          )}
          {children}
        </div>
      </div>
    </div>
  )
}
