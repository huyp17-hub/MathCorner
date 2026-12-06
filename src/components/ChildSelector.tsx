import { ChevronDown, User } from 'lucide-react'
import { useRef, useState } from 'react'
import { useChildContext } from '../hooks/useChildContext'
import { cn } from '../lib/cn'

export function ChildSelector() {
  const { children, selected, setSelected } = useChildContext()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  if (children.length <= 1) return null

  return (
    <div className="relative mb-4" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="inline-flex items-center gap-2 rounded-full border border-border-warm bg-white px-4 py-2 text-sm font-medium text-ink shadow-sm hover:bg-lavender/50"
      >
        <User className="size-4 text-muted-warm" strokeWidth={1.75} />
        <span>{selected?.full_name ?? 'Chọn con'}</span>
        <ChevronDown className={cn('size-4 text-muted-warm transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <>
          {/* backdrop to close */}
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <ul className="absolute left-0 top-full z-20 mt-1 min-w-[200px] rounded-2xl border border-border-warm bg-white py-1 shadow-lg">
            {children.map((c) => (
              <li key={c.student_id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(c)
                    setOpen(false)
                  }}
                  className={cn(
                    'flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm',
                    c.student_id === selected?.student_id
                      ? 'bg-lavender font-medium text-ink'
                      : 'text-ink/80 hover:bg-lavender/40',
                  )}
                >
                  <span className="grid size-7 place-items-center rounded-full bg-lavender text-xs font-bold text-ink">
                    {c.full_name.charAt(0)}
                  </span>
                  <span>{c.full_name}</span>
                  {c.student_code && <span className="ml-auto text-xs text-muted-warm">{c.student_code}</span>}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
