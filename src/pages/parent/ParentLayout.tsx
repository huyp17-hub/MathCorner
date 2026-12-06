import { useCallback, useEffect, useState } from 'react'
import { Outlet } from 'react-router'
import { ChildContext } from '../../hooks/useChildContext'
import { getMyChildren, type ParentChild } from '../../lib/api/parents'
import { ErrorState } from '../../components/StateViews'
import { SectionSpinner } from '../../components/ui'

export default function ParentLayout() {
  const [children, setChildren] = useState<ParentChild[]>([])
  const [selected, setSelected] = useState<ParentChild | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    getMyChildren()
      .then((list) => {
        setChildren(list)
        if (list.length > 0) setSelected((prev) => prev ?? list[0])
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Không tải được danh sách con'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(load, [load])

  if (loading) return <SectionSpinner />
  if (error) return <ErrorState message={error} onRetry={load} />

  return (
    <ChildContext.Provider value={{ children, selected, setSelected }}>
      <Outlet />
    </ChildContext.Provider>
  )
}
