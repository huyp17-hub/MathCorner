import type { Role } from '../lib/types'

const ROLE_GRADIENT: Record<Role, string> = {
  student: '#FFF1EC',
  teacher: '#E8EFE8',
  parent: '#EFEDF4',
}

export function DaiDauTrang({ role }: { role: Role }) {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 z-0 h-80"
      aria-hidden="true"
      style={{
        background: `linear-gradient(to bottom, ${ROLE_GRADIENT[role]}, transparent)`,
      }}
    />
  )
}
