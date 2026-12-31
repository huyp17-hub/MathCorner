import { cn } from '../lib/cn'
import type { Role } from '../lib/types'

const ACTIVE_BG: Record<Role, string> = {
  student: 'bg-coral-mist',
  teacher: 'bg-sage',
  parent: 'bg-lavender',
}

interface Tab {
  key: string
  label: string
  count?: number
}

interface TabVienThuocProps {
  tabs: Tab[]
  active: string
  onChange: (key: string) => void
  role?: Role
}

export function TabVienThuoc({ tabs, active, onChange, role = 'student' }: TabVienThuocProps) {
  return (
    <div className="flex max-w-[620px] gap-1 rounded-full bg-white p-1 shadow-sm" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          role="tab"
          aria-selected={active === tab.key}
          onClick={() => onChange(tab.key)}
          className={cn(
            'rounded-full px-4 py-2 text-sm font-medium transition-colors',
            'min-h-[44px]',
            active === tab.key
              ? cn(ACTIVE_BG[role], 'tet-noi text-ink')
              : 'text-muted-warm hover:text-ink hover:bg-secondary',
          )}
        >
          {tab.label}
          {tab.count != null && (
            <span className="ml-1.5 text-muted-warm"> · {tab.count}</span>
          )}
        </button>
      ))}
    </div>
  )
}
