/** Lỗi đã có sẵn thông báo tiếng Việt thân thiện — hiển thị nguyên văn. */
export class FriendlyError extends Error {
  /** Mã lỗi gốc (VD 'already_submitted') để code xử lý theo mã, không theo câu chữ */
  readonly code?: string
  constructor(message: string, code?: string) {
    super(message)
    this.name = 'FriendlyError'
    this.code = code
  }
}

/**
 * Chuyển lỗi kỹ thuật (Supabase, mạng...) thành thông báo tiếng Việt thân thiện.
 * Không bao giờ hiển thị thông báo lỗi thô cho người dùng.
 */
export function toFriendlyError(error: unknown): string {
  if (error instanceof FriendlyError) return error.message

  const code = extractField(error, 'code')
  if (code === '42501') return 'Bạn không có quyền thực hiện thao tác này.'
  if (code === '23505') return 'Dữ liệu bị trùng. Vui lòng kiểm tra lại.'
  if (code === '23503') return 'Không thể thực hiện vì dữ liệu đang được sử dụng ở nơi khác.'
  if (code === 'PGRST116') return 'Không tìm thấy dữ liệu.'

  const message = extractField(error, 'message').toLowerCase()
  if (!message) return 'Đã có lỗi xảy ra. Vui lòng thử lại.'

  if (message.includes('invalid login credentials'))
    return 'Tài khoản hoặc mật khẩu không đúng.'
  if (message.includes('email not confirmed'))
    return 'Email chưa được xác nhận. Vui lòng kiểm tra hộp thư để kích hoạt tài khoản.'
  if (message.includes('user already registered') || message.includes('already been registered'))
    return 'Email này đã được đăng ký. Vui lòng đăng nhập.'
  if (message.includes('password should be at least') || message.includes('weak password'))
    return 'Mật khẩu quá yếu. Vui lòng dùng ít nhất 6 ký tự.'
  if (message.includes('rate limit') || message.includes('too many requests'))
    return 'Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.'
  if (message.includes('unable to validate email') || message.includes('invalid email'))
    return 'Email không hợp lệ.'
  if (message.includes('failed to fetch') || message.includes('network'))
    return 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng.'
  if (message.includes('permission denied') || message.includes('row-level security'))
    return 'Bạn không có quyền thực hiện thao tác này.'
  if (message.includes('jwt') || message.includes('session'))
    return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'

  return 'Đã có lỗi xảy ra. Vui lòng thử lại.'
}

function extractField(error: unknown, field: 'message' | 'code'): string {
  if (!error) return ''
  if (field === 'message' && typeof error === 'string') return error
  if (typeof error === 'object' && field in error) {
    const value = (error as Record<string, unknown>)[field]
    if (typeof value === 'string') return value
  }
  return ''
}
