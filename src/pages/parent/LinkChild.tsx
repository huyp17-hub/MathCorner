import { KeyRound, Link2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { Alert, Button } from '../../components/ui'
import { linkParent } from '../../lib/api/parents'
import { toFriendlyError } from '../../lib/errors'

export default function LinkChild() {
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = code.trim()
    if (trimmed.length !== 8) {
      setError('Mã phụ huynh gồm 8 ký tự.')
      return
    }
    setLoading(true)
    setError(null)
    setSuccess(null)
    try {
      const result = await linkParent(trimmed)
      if (result.ok) {
        setSuccess(result.message || 'Đã liên kết thành công!')
        setCode('')
        setTimeout(() => navigate('/parent', { replace: true }), 1500)
      } else {
        setError(result.message || 'Mã không hợp lệ.')
      }
    } catch (err) {
      setError(toFriendlyError(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <PageHeader title="Liên kết con" />

      <div className="mx-auto max-w-md">
        <div className="rounded-[2rem] border border-border-warm bg-white p-6 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
          <div className="mb-5 flex items-center gap-3">
            <div className="grid size-12 place-items-center rounded-2xl bg-lavender">
              <Link2 className="size-6 text-ink/70" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="font-bold text-ink">Nhập mã phụ huynh</h2>
              <p className="text-sm text-muted-warm">Mã 8 ký tự do giáo viên cung cấp</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="parent-code" className="mb-1.5 block text-sm font-medium text-ink">
                Mã phụ huynh
              </label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-warm" strokeWidth={1.75} />
                <input
                  id="parent-code"
                  type="text"
                  maxLength={8}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.toUpperCase())
                    setError(null)
                  }}
                  placeholder="VD: AB12CD34"
                  autoComplete="off"
                  className="w-full rounded-2xl border border-border-warm bg-white py-3 pl-11 pr-4 text-center text-lg font-mono font-semibold tracking-[0.3em] text-ink placeholder:text-muted-warm/50 focus:border-coral focus:outline-none focus:ring-2 focus:ring-coral/30"
                />
              </div>
              <p className="mt-1.5 text-xs text-muted-warm">
                Giáo viên có thể in danh sách mã từ trang quản lý lớp.
              </p>
            </div>

            {error && <Alert>{error}</Alert>}
            {success && <Alert kind="success">{success}</Alert>}

            <Button type="submit" loading={loading} className="w-full" disabled={code.trim().length < 8}>
              Liên kết
            </Button>
          </form>
        </div>
      </div>
    </>
  )
}
