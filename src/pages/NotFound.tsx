import { Link } from 'react-router'

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-5xl font-bold text-coral">404</p>
      <h1 className="text-lg font-semibold">Không tìm thấy trang</h1>
      <p className="text-sm text-muted-warm">Đường dẫn không tồn tại hoặc đã bị thay đổi.</p>
      <Link to="/" className="mt-2 text-sm font-medium text-coral-dark hover:underline">
        Về trang chủ
      </Link>
    </div>
  )
}
