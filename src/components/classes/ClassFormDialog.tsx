import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { currentSchoolYear, type ClassInput } from '../../lib/api/classes'
import { toFriendlyError } from '../../lib/errors'
import type { ClassRow } from '../../lib/types'
import { Modal } from '../Modal'
import { Alert, Button, Field, Input } from '../ui'

const schema = z.object({
  name: z.string().trim().min(1, { error: 'Vui lòng nhập tên lớp.' }).max(100, { error: 'Tên lớp quá dài.' }),
  subject: z.string().trim().max(100, { error: 'Tên môn quá dài.' }),
  school_year: z
    .string()
    .trim()
    .regex(/^$|^\d{4}\s*-\s*\d{4}$/, { error: 'Năm học có dạng 2026-2027.' }),
})

type FormValues = z.infer<typeof schema>

interface ClassFormDialogProps {
  open: boolean
  onClose: () => void
  /** Có giá trị = sửa lớp; không có = tạo lớp mới */
  initial?: ClassRow
  onSubmit: (input: ClassInput) => Promise<void>
}

export function ClassFormDialog({ open, onClose, initial, onSubmit }: ClassFormDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title={initial ? 'Sửa thông tin lớp' : 'Tạo lớp mới'}>
      {/* Form chỉ render khi mở → mỗi lần mở là một form mới, không giữ dữ liệu cũ */}
      <ClassForm initial={initial} onSubmit={onSubmit} onCancel={onClose} />
    </Modal>
  )
}

function ClassForm({
  initial,
  onSubmit,
  onCancel,
}: {
  initial?: ClassRow
  onSubmit: (input: ClassInput) => Promise<void>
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
      name: initial?.name ?? '',
      subject: initial?.subject ?? '',
      school_year: initial?.school_year ?? currentSchoolYear(),
    },
  })

  const submit = async (values: FormValues) => {
    setServerError(null)
    try {
      await onSubmit({
        name: values.name,
        subject: values.subject || null,
        school_year: values.school_year.replace(/\s/g, '') || null,
      })
    } catch (e) {
      console.error(e)
      setServerError(toFriendlyError(e))
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
      {serverError && <Alert>{serverError}</Alert>}
      <Field label="Tên lớp" htmlFor={`${id}-name`} error={errors.name?.message}>
        <Input
          id={`${id}-name`}
          placeholder="Ví dụ: Lớp 10A1"
          autoComplete="off"
          autoFocus
          aria-invalid={!!errors.name}
          {...register('name')}
        />
      </Field>
      <Field label="Môn học (không bắt buộc)" htmlFor={`${id}-subject`} error={errors.subject?.message}>
        <Input
          id={`${id}-subject`}
          placeholder="Ví dụ: Toán"
          autoComplete="off"
          aria-invalid={!!errors.subject}
          {...register('subject')}
        />
      </Field>
      <Field label="Năm học" htmlFor={`${id}-year`} error={errors.school_year?.message}>
        <Input
          id={`${id}-year`}
          placeholder="2026-2027"
          inputMode="numeric"
          autoComplete="off"
          aria-invalid={!!errors.school_year}
          {...register('school_year')}
        />
      </Field>
      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={isSubmitting}>
          Huỷ
        </Button>
        <Button type="submit" loading={isSubmitting}>
          {initial ? 'Lưu thay đổi' : 'Tạo lớp'}
        </Button>
      </div>
    </form>
  )
}
