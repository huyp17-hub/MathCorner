import type { ReactNode } from 'react'
import { cn } from '../lib/cn'
import { Button } from './ui'

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="rounded-[2rem] border-2 border-dashed border-border-soft bg-white/60 px-6 py-10 text-center sm:px-10 sm:py-12">
      <p className="font-hand text-2xl text-muted-warm">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-sm text-muted-warm">{children}</div>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-[2rem] border border-status-danger-bg bg-status-danger-bg/30 px-6 py-8 text-center">
      <p className="font-medium text-status-danger">Không tải được dữ liệu</p>
      <p className="mt-1 text-sm text-status-danger/80">{message}</p>
      {onRetry && (
        <Button variant="secondary" className="mt-4" onClick={onRetry}>
          Thử lại
        </Button>
      )}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-2xl bg-border-soft motion-reduce:animate-none', className)} />
}

export function LoadingBlock({ label = 'Đang tải…', children }: { label?: string; children: ReactNode }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  )
}
