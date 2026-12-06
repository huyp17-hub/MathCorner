import { useCallback, useEffect, useState } from 'react'
import { Outlet } from 'react-router'
import { ChildContext } from '../../hooks/useChildContext'
import { getMyChildren, type ParentChild } from '../../lib/api/parents'
import { SectionSpinner } from '../../components/ui'

export default function ParentLayout() {
  const [children, setChildren] = useState<ParentChild[]>([])
  const [selected, setSelected] = useState<ParentChild | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    getMyChildren()
      .then((list) => {
        if (cancelled) return
        setChildren(list)
        if (list.length > 0) setSelected(list[0])
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  const handleSelect = useCallback((child: ParentChild) => setSelected(child), [])

  if (loading) return <SectionSpinner />

  return (
    <ChildContext.Provider value={{ children, selected, setSelected: handleSelect }}>
      <Outlet />
    </ChildContext.Provider>
  )
}
