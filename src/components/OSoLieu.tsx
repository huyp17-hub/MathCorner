import { cn } from '../lib/cn'

type ColorScheme = 'peach' | 'sage' | 'lavender'

const bgColors: Record<ColorScheme, string> = {
  peach: 'bg-peach',
  sage: 'bg-sage',
  lavender: 'bg-lavender',
}

interface OSoLieuProps {
  label: string
  value: string | number
  sub?: string
  color?: ColorScheme
  className?: string
}

export function OSoLieu({ label, value, sub, color = 'peach', className }: OSoLieuProps) {
  return (
    <div className={cn('rounded-3xl px-5 py-4', bgColors[color], className)}>
      <p className="text-[13px] font-semibold text-ink/70">{label}</p>
      <p className="mt-0.5 text-[30px] font-extrabold tabular-nums leading-tight text-ink">{value}</p>
      {sub && <p className="mt-0.5 text-[13px] text-muted-warm">{sub}</p>}
    </div>
  )
}
