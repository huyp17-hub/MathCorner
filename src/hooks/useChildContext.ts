import { createContext, useContext } from 'react'
import type { ParentChild } from '../lib/api/parents'

export interface ChildContextValue {
  children: ParentChild[]
  selected: ParentChild | null
  setSelected: (child: ParentChild) => void
}

export const ChildContext = createContext<ChildContextValue | null>(null)

export function useChildContext(): ChildContextValue {
  const ctx = useContext(ChildContext)
  if (!ctx) throw new Error('useChildContext must be used inside ChildContext.Provider')
  return ctx
}
