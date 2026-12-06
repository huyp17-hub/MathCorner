import { useCallback, useId, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { BookOpen, ArrowRight } from 'lucide-react'
import { KhoiDauTrang } from '../../components/KhoiDauTrang'
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { Alert, Button, Input } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { joinClass, listStudentClasses } from '../../lib/api/classes'
import { toFriendlyError } from '../../lib/errors'

export default function StudentClasses() {
  const loader = useCallback(() => listStudentClasses(), [])
  const { data: classes, error, loading, reload } = useAsyncData(loader)

  return (
    <>
      <KhoiDauTrang title="Lớp của em" />
      <JoinClassForm onJoined={reload} />

      <section aria-labelledby="my-classes" className="mt-8">
        <h2 id="my-classes" className="mb-4 text-lg font-bold text-ink">
          Các lớp đang học
        </h2>
        {loading && !classes ? (
          <LoadingBlock label="Đang tải danh sách lớp…">
            <div className="grid gap-4 sm:grid-cols-2">
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
            </div>
          </LoadingBlock>
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : classes && classes.length === 0 ? (
          <EmptyState title="Em chưa vào lớp nào">Nhập mã lớp giáo viên đưa ở ô phía trên để vào lớp.</EmptyState>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {classes?.map((c) => (
              <li key={c.id}>
                <Link
                  to={`/student/classes/${c.id}`}
                  className="group block rounded-[2rem] bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)] transition-all hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="flex items-start gap-3">
                    <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-peach">
                      <BookOpen className="size-5 text-ink" strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold [overflow-wrap:anywhere] text-ink">{c.name}</p>
                      <p className="mt-0.5 text-sm text-muted-warm">
                        {[c.subject, c.school_year].filter(Boolean).join(' · ')}
                      </p>
                      {c.teacher_name && <p className="mt-2 text-sm text-ink/80">Giáo viên: {c.teacher_name}</p>}
                    </div>
                    <ArrowRight className="size-5 shrink-0 text-muted-warm transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

function JoinClassForm({ onJoined }: { onJoined: () => void }) {
  const id = useId()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const value = code.replace(/\s/g, '').toUpperCase()
    if (value.length !== 6) {
      setResult({ kind: 'error', text: 'Mã lớp gồm 6 ký tự.' })
      return
    }
    setBusy(true)
    setResult(null)
    try {
      await joinClass(value)
      setResult({ kind: 'success', text: 'Em đã vào lớp.' })
      setCode('')
      onJoined()
    } catch (err) {
      console.error(err)
      setResult({ kind: 'error', text: toFriendlyError(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={submit}
      className="mt-6 rounded-[2rem] bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]"
      aria-labelledby={`${id}-title`}
      noValidate
    >
      <h2 id={`${id}-title`} className="font-bold text-ink">
        Vào lớp mới
      </h2>
      <label htmlFor={`${id}-code`} className="mt-1 block text-sm text-muted-warm">
        Nhập mã lớp 6 ký tự do giáo viên cung cấp
      </label>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Input
          id={`${id}-code`}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          maxLength={8}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="VD: ABC123"
          aria-invalid={result?.kind === 'error'}
          className="font-mono text-lg tracking-[0.3em] uppercase sm:w-48"
        />
        <Button type="submit" loading={busy}>
          Vào lớp
        </Button>
      </div>
      <div aria-live="polite" className="mt-3 empty:hidden">
        {result && <Alert kind={result.kind}>{result.text}</Alert>}
      </div>
    </form>
  )
}
