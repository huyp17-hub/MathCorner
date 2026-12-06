import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import type { ClassStudent } from '../../lib/api/classes'
import { toFriendlyError } from '../../lib/errors'
import { Modal } from '../Modal'
import { Alert, Button, Field, Input } from '../ui'

const schema = z.object({
  full_name: z.string().trim().min(1, { error: 'Vui lòng nhập họ tên.' }).max(100, { error: 'Họ tên quá dài.' }),
  student_code: z.string().trim().max(30, { error: 'Mã học sinh tối đa 30 ký tự.' }),
})

type FormValues = z.infer<typeof schema>

export function EditStudentDialog({
  student,
  onClose,
  onSubmit,
}: {
  student: ClassStudent | null
  onClose: () => void
  onSubmit: (input: { full_name: string; student_code: string | null }) => Promise<void>
}) {
  return (
    <Modal open={!!student} onClose={onClose} title="Sửa thông tin học sinh">
      {student && <EditStudentForm student={student} onCancel={onClose} onSubmit={onSubmit} />}
    </Modal>
  )
}

function EditStudentForm({
  student,
  onCancel,
  onSubmit,
}: {
  student: ClassStudent
  onCancel: () => void
  onSubmit: (input: { full_name: string; student_code: string | null }) => Promise<void>
}) {
  const id = useId()
  const [serverError, setServerError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { full_name: student.full_name, student_code: student.student_code ?? '' },
  })

  const submit = async (values: FormValues) => {
    setServerError(null)
    try {
      await onSubmit({ full_name: values.full_name, student_code: values.student_code || null })
    } catch (e) {
      console.error(e)
      setServerError(toFriendlyError(e))
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
      {serverError && <Alert>{serverError}</Alert>}
      <Field label="Họ và tên" htmlFor={`${id}-name`} error={errors.full_name?.message}>
        <Input id={`${id}-name`} autoComplete="off" autoFocus aria-invalid={!!errors.full_name} {...register('full_name')} />
      </Field>
      <Field label="Mã học sinh" htmlFor={`${id}-code`} error={errors.student_code?.message}>
        <Input id={`${id}-code`} autoComplete="off" aria-invalid={!!errors.student_code} {...register('student_code')} />
      </Field>
      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={isSubmitting}>
          Huỷ
        </Button>
        <Button type="submit" loading={isSubmitting}>
          Lưu
        </Button>
      </div>
    </form>
  )
}
