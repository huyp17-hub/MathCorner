import { useCallback, useEffect, useState } from 'react'
import { toFriendlyError } from '../lib/errors'

export interface AsyncData<T> {
  /** Dữ liệu lần tải gần nhất (vẫn giữ trong lúc tải lại) */
  data: T | undefined
  /** Thông báo lỗi tiếng Việt (đã chuyển đổi), null nếu không lỗi */
  error: string | null
  loading: boolean
  reload: () => void
  /** Cập nhật dữ liệu tại chỗ sau khi sửa (không cần tải lại) */
  setData: React.Dispatch<React.SetStateAction<T | undefined>>
}

interface Settled<T> {
  loader: () => Promise<T>
  version: number
  error: string | null
}

/**
 * Tải dữ liệu bất đồng bộ, bỏ qua kết quả cũ khi loader đổi / component unmount.
 * `loader` phải ổn định (bọc bằng useCallback) — đổi loader sẽ tải lại.
 */
export function useAsyncData<T>(loader: () => Promise<T>): AsyncData<T> {
  const [data, setData] = useState<T>()
  const [version, setVersion] = useState(0)
  const [settled, setSettled] = useState<Settled<T> | null>(null)

  useEffect(() => {
    let ignore = false
    loader().then(
      (result) => {
        if (ignore) return
        setData(result)
        setSettled({ loader, version, error: null })
      },
      (e: unknown) => {
        console.error(e)
        if (!ignore) setSettled({ loader, version, error: toFriendlyError(e) })
      },
    )
    return () => {
      ignore = true
    }
  }, [loader, version])

  // Đang tải khi kết quả gần nhất không ứng với request hiện tại
  const loading = !settled || settled.loader !== loader || settled.version !== version
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  return { data, error: loading ? null : settled.error, loading, reload, setData }
}
