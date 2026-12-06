import { useOutletContext } from 'react-router'
import type { ClassRow } from '../lib/types'

export interface ClassContext {
  cls: ClassRow
  setCls: (c: ClassRow) => void
}

/** Dùng trong các trang con của /teacher/classes/:classId */
export function useClassContext(): ClassContext {
  return useOutletContext<ClassContext>()
}
