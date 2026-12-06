import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router'
import { z } from 'zod'
import { AuthLayout } from '../../components/AuthLayout'
import { GoogleButton, OrDivider } from '../../components/GoogleAuth'
import { Alert, Button, Field, Input } from '../../components/ui'
import { signInWithGoogle, toLoginEmail } from '../../lib/auth'
import { toFriendlyError } from '../../lib/errors'
import { isDemoMode, isSupabaseConfigured, supabase } from '../../lib/supabase'

const schema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, { error: 'Vui lòng nhập email hoặc tên đăng nhập.' })
    .refine((v) => (v.includes('@') ? z.email().safeParse(v).success : /^[a-z0-9._-]+$/i.test(v)), {
      error: 'Email hoặc tên đăng nhập không hợp lệ.',
    }),
  password: z.string().min(1, { error: 'Vui lòng nhập mật khẩu.' }),
})

type FormValues = z.infer<typeof schema>

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'
  const [serverError, setServerError] = useState<string | null>(null)
  const [googleLoading, setGoogleLoading] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  const onSubmit = async (values: FormValues) => {
    setServerError(null)
    const { error } = await supabase.auth.signInWithPassword({
      email: toLoginEmail(values.identifier),
      password: values.password,
    })
    if (error) {
      setServerError(toFriendlyError(error))
      return
    }
    navigate(from, { replace: true })
  }

  const handleGoogle = async () => {
    setServerError(null)
    setGoogleLoading(true)
    const { error } = await signInWithGoogle()
    if (error) {
      setServerError(toFriendlyError(error))
      setGoogleLoading(false)
    }
  }

  return (
    <AuthLayout title="Đăng nhập" subtitle="Dành cho giáo viên, học sinh và phụ huynh">
      <div className="space-y-4">
        {serverError && <Alert>{serverError}</Alert>}

        {!isDemoMode && (
          <>
            <GoogleButton onClick={handleGoogle} loading={googleLoading} disabled={!isSupabaseConfigured}>
              Đăng nhập bằng Google
            </GoogleButton>
            <OrDivider />
          </>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Field
            label="Email hoặc tên đăng nhập"
            htmlFor="identifier"
            error={errors.identifier?.message}
            hint="Học sinh được giáo viên cấp tài khoản thì nhập tên đăng nhập."
          >
            <Input
              id="identifier"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="ten@vidu.com"
              aria-invalid={!!errors.identifier}
              {...register('identifier')}
            />
          </Field>

          <Field label="Mật khẩu" htmlFor="password" error={errors.password?.message}>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              {...register('password')}
            />
          </Field>

          <Button type="submit" className="w-full" loading={isSubmitting} disabled={!isSupabaseConfigured}>
            Đăng nhập
          </Button>
        </form>
      </div>

      <p className="text-center text-sm text-muted-warm">
        Chưa có tài khoản?{' '}
        <Link to="/register" className="font-medium text-coral-dark hover:underline">
          Đăng ký
        </Link>
      </p>
    </AuthLayout>
  )
}
