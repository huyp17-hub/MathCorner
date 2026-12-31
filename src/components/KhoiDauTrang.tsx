import type { ReactNode } from 'react'

interface KhoiDauTrangProps {
  handwriting?: string
  handwritingIcon?: string
  title: string
  summary?: ReactNode
  badge?: ReactNode
  actions?: ReactNode
}

export function KhoiDauTrang({ handwriting, handwritingIcon, title, summary, badge, actions }: KhoiDauTrangProps) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0" data-chao>
        {handwriting && (
          <p className="font-hand text-lg text-coral-dark">
            {handwritingIcon && <span className="mr-1">{handwritingIcon}</span>}
            {handwriting}
          </p>
        )}
        <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-[40px] sm:leading-tight">
          {title}
        </h1>
        {summary && (
          <p className="mt-1 text-sm text-muted-warm sm:text-base">{summary}</p>
        )}
      </div>
      <div className="mt-3 flex shrink-0 items-center gap-3 sm:mt-0" data-chao-nut>
        {badge}
        {actions}
      </div>
    </div>
  )
}
