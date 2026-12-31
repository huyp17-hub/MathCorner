import { useLayoutEffect } from 'react'
import { dangTet } from '../lib/tet'

/**
 * Bật bảng màu Tết cho cả trang (gồm cả hộp thoại nằm ngoài layout).
 * `yenTinh` = true thì giữ giao diện thường, dùng cho trang làm bài.
 */
export function useGiaoDienTet(yenTinh = false): boolean {
  const tet = dangTet() && !yenTinh
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('tet', tet)
    return () => document.documentElement.classList.remove('tet')
  }, [tet])
  return tet
}
