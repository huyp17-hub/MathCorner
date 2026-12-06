import { useState } from 'react'
import { DEMO_ACCOUNTS } from '../demo/data'
import { resetDemo } from '../demo/db'
import { supabase } from '../lib/supabase'
import { ROLE_LABELS, type Role } from '../lib/types'
import { Button } from './ui'

const ROLE_DESC: Record<Role, string> = {
  teacher: 'Cô Trần Thị Mai — 2 lớp',
  student: 'Nguyễn Văn An — lớp 10A1, 11B2',
  parent: 'Phụ huynh của An và Bình',
}

/** Khung đăng nhập nhanh ở trang đăng nhập (chỉ chế độ demo) */
export function DemoQuickLogin() {
  const [busy, setBusy] = useState<Role | null>(null)

  const enter = async (role: Role) => {
    setBusy(role)
    // GuestOnly tự chuyển trang khi phiên đăng nhập thay đổi
    await supabase.auth.signInWithPassword({ email: DEMO_ACCOUNTS[role], password: 'demo' })
  }

  return (
    <section aria-labelledby="demo-title" className="rounded-xl border border-amber-200 bg-amber-50 p-3">
      <h2 id="demo-title" className="text-sm font-semibold text-amber-900">
        Chế độ demo — dữ liệu giả, không cần máy chủ
      </h2>
      <p className="mt-0.5 text-xs text-amber-800">Chọn vai trò để vào xem ngay:</p>
      <div className="mt-2 grid gap-2">
        {(['teacher', 'student', 'parent'] as const).map((r) => (
          <Button
            key={r}
            type="button"
            variant="secondary"
            className="justify-between text-left"
            loading={busy === r}
            disabled={busy !== null && busy !== r}
            onClick={() => enter(r)}
          >
            <span className="shrink-0 font-semibold whitespace-nowrap">{ROLE_LABELS[r]}</span>
            <span className="min-w-0 truncate text-xs font-normal text-muted-warm">{ROLE_DESC[r]}</span>
          </Button>
        ))}
      </div>
      <p className="mt-2 text-xs text-amber-800">
        Hoặc đăng nhập bằng <code>gv@demo.vn</code>, <code>hs1@demo.vn</code>, <code>ph1@demo.vn</code> với mật khẩu bất kỳ.
      </p>
    </section>
  )
}

/** Dải thông báo phía trên khi đang ở chế độ demo */
export function DemoBanner() {
  const reset = () => {
    if (!window.confirm('Xoá mọi thay đổi và quay về dữ liệu mẫu ban đầu?')) return
    resetDemo()
    window.location.assign('/')
  }
  return (
    <div className="bg-amber-100 text-amber-900">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 px-4 py-1.5 text-xs">
        <span>
          <strong>Chế độ demo</strong> · dữ liệu giả, lưu trong trình duyệt này
        </span>
        <button type="button" onClick={reset} className="min-h-6 font-medium underline hover:no-underline">
          Đặt lại dữ liệu
        </button>
      </div>
    </div>
  )
}
