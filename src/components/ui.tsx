import {
  forwardRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react'
import { cn } from '../lib/cn'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-coral text-ink hover:bg-coral/90 disabled:bg-coral/40',
  secondary:
    'bg-white text-ink border border-border-warm hover:bg-secondary disabled:text-muted-warm/50',
  ghost: 'text-ink hover:bg-secondary disabled:text-muted-warm/50',
  danger: 'bg-status-danger text-white hover:bg-status-danger/90 disabled:bg-status-danger/40',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  loading?: boolean
}

export function Button({
  variant = 'primary',
  loading = false,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={cn(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2 text-sm font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral-dark disabled:cursor-not-allowed active:scale-[0.97]',
        buttonVariants[variant],
        className,
      )}
    >
      {loading && <Spinner className="size-4" />}
      {children}
    </button>
  )
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return (
      <input
        ref={ref}
        {...props}
        className={cn(
          'block min-h-11 w-full rounded-2xl border border-border-warm bg-white px-4 py-2 text-base text-ink placeholder:text-muted-warm/60 focus:border-coral focus:ring-2 focus:ring-coral-mist focus:outline-none aria-invalid:border-status-danger aria-invalid:focus:ring-status-danger-bg sm:text-sm',
          className,
        )}
      />
    )
  },
)

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        {...props}
        className={cn(
          'block w-full rounded-2xl border border-border-warm bg-white px-4 py-2 text-base text-ink placeholder:text-muted-warm/60 focus:border-coral focus:ring-2 focus:ring-coral-mist focus:outline-none aria-invalid:border-status-danger sm:text-sm',
          className,
        )}
      />
    )
  },
)

interface FieldProps {
  label: string
  htmlFor: string
  error?: string
  hint?: string
  children: ReactNode
}

export function Field({ label, htmlFor, error, hint, children }: FieldProps) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-sm text-status-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-warm">{hint}</p>
      ) : null}
    </div>
  )
}

export function Alert({
  kind = 'error',
  children,
}: {
  kind?: 'error' | 'success' | 'info'
  children: ReactNode
}) {
  const styles = {
    error: 'border-status-danger-bg bg-status-danger-bg/50 text-status-danger',
    success: 'border-status-success-bg bg-status-success-bg/50 text-status-success',
    info: 'border-status-info-bg bg-status-info-bg/50 text-status-info',
  }[kind]
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={cn('rounded-2xl border px-4 py-2.5 text-sm', styles)}>
      {children}
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg
      className={cn('animate-spin text-current', className ?? 'size-6')}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

export function SectionSpinner({ label = 'Đang tải…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-muted-warm">
      <Spinner className="size-5 text-coral" />
      {label}
    </div>
  )
}

export function FullPageSpinner({ label = 'Đang tải…' }: { label?: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 text-muted-warm">
      <Spinner className="size-8 text-coral" />
      <p className="text-sm">{label}</p>
    </div>
  )
}
