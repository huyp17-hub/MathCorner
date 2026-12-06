import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { toFriendlyError } from '../lib/errors'
import { Alert, Button } from './ui'

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  children: ReactNode
  /** Nút ở chân hộp thoại */
  footer?: ReactNode
  size?: 'md' | 'lg' | 'xl'
}

/**
 * Hộp thoại dùng <dialog> gốc của trình duyệt: tự giữ focus bên trong,
 * đóng bằng Esc, trả focus về nút đã mở khi đóng.
 */
export function Modal({ open, onClose, title, description, children, footer, size = 'md' }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Esc: không để trình duyệt tự đóng; để component cha quyết định (có thể cần hỏi xác nhận)
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className={cn(
        'm-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-hidden rounded-[2rem] bg-white p-0 text-ink shadow-xl backdrop:bg-ink/50',
        { md: 'max-w-md', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size],
      )}
    >
      {open && (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-border-warm px-5 py-4">
            <div className="min-w-0">
              <h2 id={titleId} className="text-lg font-semibold">
                {title}
              </h2>
              {description && <div className="mt-1 text-sm text-muted-warm">{description}</div>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="-m-2 inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-warm hover:bg-secondary hover:text-ink"
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && (
            <div className="flex flex-col-reverse gap-2 border-t border-border-warm px-5 py-3 sm:flex-row sm:justify-end">
              {footer}
            </div>
          )}
        </div>
      )}
    </dialog>
  )
}

interface ConfirmDialogProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  confirmLabel: string
  danger?: boolean
  /** Ném lỗi (đã là thông báo thân thiện) nếu thất bại; hộp thoại sẽ hiển thị lỗi */
  onConfirm: () => Promise<void>
}

export function ConfirmDialog({
  open,
  onClose,
  title,
  children,
  confirmLabel,
  danger = false,
  onConfirm,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleClose = () => {
    if (busy) return
    setError(null)
    onClose()
  }

  const handleConfirm = async () => {
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
      setBusy(false)
      onClose()
    } catch (e) {
      setBusy(false)
      console.error(e)
      setError(toFriendlyError(e))
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={busy}>
            Huỷ
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={handleConfirm} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-ink/80">
        {children}
        {error && <Alert>{error}</Alert>}
      </div>
    </Modal>
  )
}
