import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { z } from 'zod'
import { AuthLayout } from '../../components/AuthLayout'
import { GoogleButton, OrDivider } from '../../components/GoogleAuth'
import { Alert, Button, Field, Input } from '../../components/ui'
import { signInWithGoogle } from '../../lib/auth'
import { cn } from '../../lib/cn'
import { toFriendlyError } from '../../lib/errors'
import { isDemoMode, isSupabaseConfigured, supabase } from '../../lib/supabase'
import { ROLE_LABELS, ROLES, type Role } from '../../lib/types'

const ROLE_HINTS: Record<Role, string> = {
  teacher: 'Tạo lớp, giao bài, điểm danh',
  student: 'Vào lớp bằng mã lớp, làm bài',
  parent: 'Theo dõi kết quả học của con',
}

const schema = z
  .object({
    role: z.enum(['teacher', 'student', 'parent'], { error: 'Vui lòng chọn vai trò.' }),
    fullName: z
      .string()
      .trim()
      .min(2, { error: 'Vui lòng nhập họ và tên.' })
      .max(100, { error: 'Họ tên quá dài.' }),
    email: z.email({ error: 'Email không hợp lệ.' }),
    phone: z
      .string()
      .trim()
      .regex(/^$|^(\+?84|0)\d{9,10}$/, { error: 'Số điện thoại không hợp lệ.' }),
    password: z.string().min(6, { error: 'Mật khẩu cần ít nhất 6 ký tự.' }),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    error: 'Mật khẩu nhập lại không khớp.',
  })

type FormValues = z.infer<typeof schema>

export default function Register() {
  const navigate = useNavigate()
  const [serverError, setServerError] = useState<string | null>(null)
  const [needsConfirm, setNeedsConfirm] = useState<string | null>(null)
  const [googleLoading, setGoogleLoading] = useState(false)

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { role: 'student', phone: '' },
  })

  const role = useWatch({ control, name: 'role' })

  const onSubmit = async (values: FormValues) => {
    setServerError(null)
    const { data, error } = await supabase.auth.signUp({
      email: values.email.trim(),
      password: values.password,
      options: {
        data: {
          full_name: values.fullName,
          role: values.role,
          phone: values.phone || null,
        },
        emailRedirectTo: window.location.origin,
      },
    })
    if (error) {
      setServerError(toFriendlyError(error))
      return
    }
    if (data.session) {
      navigate('/', { replace: true })
    } else {
      setNeedsConfirm(values.email.trim())
    }
  }

  const handleGoogle = async () => {
    setServerError(null)
    setGoogleLoading(true)
    const { error } = await signInWithGoogle(role)
    if (error) {
      setServerError(toFriendlyError(error))
      setGoogleLoading(false)
    }
  }

  if (needsConfirm) {
    return (
      <AuthLayout title="Kiểm tra email của bạn">
        <Alert kind="success">
          Đã gửi email xác nhận tới <strong>{needsConfirm}</strong>. Hãy mở email và bấm vào liên kết để kích
          hoạt tài khoản, sau đó đăng nhập.
        </Alert>
        <Link
          to="/login"
          className="block text-center text-sm font-medium text-coral-dark hover:underline"
        >
          Về trang đăng nhập
        </Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Tạo tài khoản">
      <div className="space-y-4">
        {serverError && <Alert>{serverError}</Alert>}

        <fieldset>
          <legend className="mb-2 block text-sm font-medium text-ink/80">Bạn là</legend>
          <div className="grid grid-cols-3 gap-2">
            {ROLES.map((r) => (
              <label
                key={r}
                className={cn(
                  'flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-2xl border p-2 text-center transition-colors',
                  'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-coral-dark',
                  role === r
                    ? 'border-coral bg-coral-mist text-ink ring-1 ring-coral'
                    : 'border-border-warm text-ink/80 hover:bg-secondary',
                )}
              >
                <input type="radio" value={r} className="sr-only" {...register('role')} />
                <span className="text-sm font-medium">{ROLE_LABELS[r]}</span>
                <span className="mt-0.5 hidden text-xs text-muted-warm sm:block">{ROLE_HINTS[r]}</span>
              </label>
            ))}
          </div>
          {errors.role && <p className="mt-1 text-sm text-status-danger">{errors.role.message}</p>}
        </fieldset>

        {!isDemoMode && (
          <>
            <GoogleButton onClick={handleGoogle} loading={googleLoading} disabled={!isSupabaseConfigured}>
              Đăng ký bằng Google
            </GoogleButton>
            <OrDivider />
          </>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Field label="Họ và tên" htmlFor="fullName" error={errors.fullName?.message}>
            <Input
              id="fullName"
              autoComplete="name"
              placeholder="Nguyễn Văn A"
              aria-invalid={!!errors.fullName}
              {...register('fullName')}
            />
          </Field>

          <Field label="Email" htmlFor="email" error={errors.email?.message}>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="ten@vidu.com"
              aria-invalid={!!errors.email}
              {...register('email')}
            />
          </Field>

          {role === 'parent' && (
            <Field
              label="Số điện thoại (không bắt buộc)"
              htmlFor="phone"
              error={errors.phone?.message}
              hint="Giáo viên sẽ thấy số này để liên lạc khi cần."
            >
              <Input
                id="phone"
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                placeholder="0912345678"
                aria-invalid={!!errors.phone}
                {...register('phone')}
              />
            </Field>
          )}

          <Field label="Mật khẩu" htmlFor="password" error={errors.password?.message}>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              aria-invalid={!!errors.password}
              {...register('password')}
            />
          </Field>

          <Field label="Nhập lại mật khẩu" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              aria-invalid={!!errors.confirmPassword}
              {...register('confirmPassword')}
            />
          </Field>

          <Button type="submit" className="w-full" loading={isSubmitting} disabled={!isSupabaseConfigured}>
            Đăng ký
          </Button>
        </form>
      </div>

      <p className="text-center text-sm text-muted-warm">
        Đã có tài khoản?{' '}
        <Link to="/login" className="font-medium text-coral-dark hover:underline">
          Đăng nhập
        </Link>
      </p>
    </AuthLayout>
  )
}
