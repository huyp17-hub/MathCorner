import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import type { SessionInput } from '../../lib/api/attendance'
import { todayVN } from '../../lib/attendance'
import { toFriendlyError } from '../../lib/errors'
import type { Session } from '../../lib/types'
import { Modal } from '../Modal'
import { Alert, Button, Field, Input } from '../ui'

const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Vui lòng chọn ngày.' }),
  period: z.string().trim().max(50, { error: 'Tối đa 50 ký tự.' }),
  note: z.string().trim().max(500, { error: 'Tối đa 500 ký tự.' }),
})

type FormValues = z.infer<typeof schema>

export function SessionFormDialog({
  open,
  onClose,
  initial,
  onSubmit,
}: {
  open: boolean
  onClose: () => void
  initial?: Session
  onSubmit: (input: SessionInput) => Promise<void>
}) {
  return (
    <Modal open={open} onClose={onClose} title={initial ? 'Sửa buổi học' : 'Tạo buổi học'}>
      <SessionForm initial={initial} onSubmit={onSubmit} onCancel={onClose} />
    </Modal>
  )
}

function SessionForm({
  initial,
  onSubmit,
  onCancel,
}: {
  initial?: Session
  onSubmit: (input: SessionInput) => Promise<void>
  onCancel: () => void
}) {
  const id = useId()
  const [serverError, setServerError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      date: initial?.date ?? todayVN(),
      period: initial?.period ?? '',
      note: initial?.note ?? '',
    },
  })

  const submit = async (values: FormValues) => {
    setServerError(null)
    try {
      await onSubmit({ date: values.date, period: values.period || null, note: values.note || null })
    } catch (e) {
      console.error(e)
      setServerError(toFriendlyError(e))
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
      {serverError && <Alert>{serverError}</Alert>}
      <Field label="Ngày học" htmlFor={`${id}-date`} error={errors.date?.message}>
        <Input id={`${id}-date`} type="date" aria-invalid={!!errors.date} {...register('date')} />
      </Field>
      <Field label="Tiết / giờ (không bắt buộc)" htmlFor={`${id}-period`} error={errors.period?.message}>
        <Input
          id={`${id}-period`}
          placeholder="Ví dụ: Tiết 1-2 hoặc 7:30"
          autoComplete="off"
          aria-invalid={!!errors.period}
          {...register('period')}
        />
      </Field>
      <Field label="Ghi chú (không bắt buộc)" htmlFor={`${id}-note`} error={errors.note?.message}>
        <Input
          id={`${id}-note`}
          placeholder="Ví dụ: Bài 3 — Hàm số bậc hai"
          autoComplete="off"
          aria-invalid={!!errors.note}
          {...register('note')}
        />
      </Field>
      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={isSubmitting}>
          Huỷ
        </Button>
        <Button type="submit" loading={isSubmitting}>
          {initial ? 'Lưu' : 'Tạo và điểm danh'}
        </Button>
      </div>
    </form>
  )
}
