import { useId, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { createStudentAccounts, type CreatedStudent } from '../../lib/api/classes'
import { cn } from '../../lib/cn'
import { downloadTextFile, parseStudentList, toCsv } from '../../lib/csv'
import { toFriendlyError } from '../../lib/errors'
import { slugify } from '../../lib/text'
import { Modal } from '../Modal'
import { Alert, Button, Textarea } from '../ui'

const BATCH_SIZE = 100

const RESULT_ERRORS: Record<NonNullable<CreatedStudent['error']>, string> = {
  invalid_name: 'Họ tên không hợp lệ',
  invalid_email: 'Email không hợp lệ',
  email_taken_not_student: 'Email đã dùng cho tài khoản không phải học sinh',
  create_failed: 'Không tạo được tài khoản',
}

interface AddStudentsDialogProps {
  open: boolean
  onClose: () => void
  classId: string
  className: string
  joinCode: string
  /** Gọi sau khi đã thêm học sinh để tải lại danh sách */
  onAdded: () => void
}

export function AddStudentsDialog(props: AddStudentsDialogProps) {
  const [results, setResults] = useState<CreatedStudent[] | null>(null)
  const [busy, setBusy] = useState(false)

  const handleClose = () => {
    if (busy) return
    if (results?.some((r) => r.password)) {
      const ok = window.confirm(
        'Mật khẩu sẽ không hiển thị lại sau khi đóng. Bạn đã tải về hoặc in danh sách tài khoản chưa?',
      )
      if (!ok) return
    }
    setResults(null)
    props.onClose()
  }

  return (
    <Modal
      open={props.open}
      onClose={handleClose}
      title={results ? 'Tài khoản học sinh đã tạo' : 'Thêm học sinh'}
      description={props.className}
      size="xl"
    >
      {results ? (
        <ResultsView results={results} className={props.className} onClose={handleClose} />
      ) : (
        <InputView
          {...props}
          busy={busy}
          setBusy={setBusy}
          onDone={(r) => {
            setResults(r)
            props.onAdded()
          }}
          onCancel={handleClose}
        />
      )}
    </Modal>
  )
}

function InputView({
  classId,
  joinCode,
  busy,
  setBusy,
  onDone,
  onCancel,
}: AddStudentsDialogProps & {
  busy: boolean
  setBusy: (v: boolean) => void
  onDone: (results: CreatedStudent[]) => void
  onCancel: () => void
}) {
  const id = useId()
  const fileRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<string | null>(null)

  const drafts = useMemo(() => parseStudentList(text), [text])
  const valid = drafts.filter((d) => !d.error)
  const invalidCount = drafts.length - valid.length

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 1024 * 1024) {
      setError('File quá lớn (tối đa 1 MB).')
      return
    }
    setError(null)
    setText(await file.text())
  }

  const downloadTemplate = () => {
    downloadTextFile(
      'mau-danh-sach-hoc-sinh.csv',
      toCsv([
        ['Họ tên', 'Mã HS', 'Email (không bắt buộc)'],
        ['Nguyễn Văn An', 'HS001', ''],
        ['Trần Thị Bình', 'HS002', 'binh@example.com'],
      ]),
    )
  }

  const submit = async () => {
    setBusy(true)
    setError(null)
    const all: CreatedStudent[] = []
    try {
      for (let i = 0; i < valid.length; i += BATCH_SIZE) {
        setProgress(`Đang tạo ${Math.min(i + BATCH_SIZE, valid.length)}/${valid.length} tài khoản…`)
        const batch = valid.slice(i, i + BATCH_SIZE).map((d) => ({
          full_name: d.full_name,
          student_code: d.student_code || null,
          email: d.email || null,
        }))
        all.push(...(await createStudentAccounts(classId, batch)))
      }
      onDone(all)
    } catch (e) {
      console.error(e)
      // Nếu đã tạo được một phần thì vẫn hiển thị để giáo viên lưu mật khẩu
      if (all.length) onDone(all)
      else setError(toFriendlyError(e))
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-coral-mist bg-coral-mist/40 p-4 text-sm text-ink">
        <h3 className="font-semibold">Cách 1 — Học sinh tự vào lớp</h3>
        <p className="mt-1">
          Học sinh tự đăng ký tài khoản, sau đó vào mục <strong>Lớp của em</strong> và nhập mã lớp{' '}
          <span className="rounded bg-white px-1.5 py-0.5 font-mono font-semibold tracking-widest">{joinCode}</span>.
        </p>
      </section>

      <section className="space-y-3">
        <div>
          <h3 className="font-semibold text-ink">Cách 2 — Giáo viên tạo tài khoản</h3>
          <p className="mt-1 text-sm text-muted-warm">
            Dán danh sách từ Excel (mỗi dòng một học sinh): <strong>Họ tên</strong>, <strong>Mã HS</strong>{' '}
            (không bắt buộc), <strong>Email</strong> (không bắt buộc). Học sinh không có email sẽ được cấp tên đăng
            nhập và mật khẩu.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            className="sr-only"
            id={`${id}-file`}
            onChange={handleFile}
            tabIndex={-1}
          />
          <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()} disabled={busy}>
            Chọn file CSV
          </Button>
          <Button type="button" variant="ghost" onClick={downloadTemplate}>
            Tải file mẫu
          </Button>
        </div>

        <label htmlFor={`${id}-text`} className="sr-only">
          Danh sách học sinh
        </label>
        <Textarea
          id={`${id}-text`}
          rows={6}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={busy}
          placeholder={'Nguyễn Văn An\tHS001\nTrần Thị Bình\tHS002\tbinh@example.com'}
          className="font-mono"
          spellCheck={false}
        />
      </section>

      {drafts.length > 0 && (
        <section aria-labelledby={`${id}-preview`}>
          <h3 id={`${id}-preview`} className="mb-2 text-sm font-semibold text-ink">
            Xem trước: {valid.length} hợp lệ
            {invalidCount > 0 && <span className="text-status-danger"> · {invalidCount} dòng lỗi sẽ bị bỏ qua</span>}
          </h3>
          <div className="max-h-64 overflow-auto rounded-2xl border border-border-warm">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-kem text-xs text-muted-warm uppercase">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Dòng</th>
                  <th scope="col" className="px-3 py-2 font-medium">Họ tên</th>
                  <th scope="col" className="px-3 py-2 font-medium">Mã HS</th>
                  <th scope="col" className="px-3 py-2 font-medium">Email</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {drafts.map((d) => (
                  <tr key={d.line} className={cn(d.error && 'bg-status-danger-bg/30')}>
                    <td className="px-3 py-2 text-muted-warm tabular-nums">{d.line}</td>
                    <td className="px-3 py-2 [overflow-wrap:anywhere]">
                      {d.full_name || <span className="text-muted-warm/60">—</span>}
                      {d.error && <p className="text-xs text-status-danger">{d.error}</p>}
                    </td>
                    <td className="px-3 py-2">{d.student_code}</td>
                    <td className="px-3 py-2 [overflow-wrap:anywhere]">{d.email}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {error && <Alert>{error}</Alert>}
      {progress && (
        <p role="status" className="text-sm text-muted-warm">
          {progress}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 border-t border-border-warm pt-4 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
          Đóng
        </Button>
        <Button type="button" onClick={submit} loading={busy} disabled={valid.length === 0}>
          {valid.length > 0 ? `Tạo ${valid.length} tài khoản` : 'Tạo tài khoản'}
        </Button>
      </div>
    </div>
  )
}

function ResultsView({
  results,
  className,
  onClose,
}: {
  results: CreatedStudent[]
  className: string
  onClose: () => void
}) {
  const created = results.filter((r) => r.status === 'created').length
  const existing = results.filter((r) => r.status === 'existing').length
  const failed = results.filter((r) => r.status === 'error').length
  const hasPasswords = results.some((r) => r.password)

  const rowsForExport = () =>
    results
      .filter((r) => r.status !== 'error')
      .map((r) => [r.full_name, r.student_code ?? '', r.login ?? '', r.password ?? '(dùng mật khẩu hiện có)'])

  const download = () => {
    downloadTextFile(
      `tai-khoan-${slugify(className, 'lop')}.csv`,
      toCsv([['Họ tên', 'Mã HS', 'Tên đăng nhập / Email', 'Mật khẩu'], ...rowsForExport()]),
    )
  }

  const print = () => {
    const w = window.open('', '_blank')
    if (!w) return
    const rows = rowsForExport()
      .map(
        (r) =>
          `<div class="card"><p class="name">${esc(r[0])}${r[1] ? ` (${esc(r[1])})` : ''}</p>` +
          `<p>Đăng nhập: <b>${esc(r[2])}</b></p><p>Mật khẩu: <b>${esc(r[3])}</b></p>` +
          `<p class="hint">Lớp ${esc(className)} · ${esc(window.location.origin)}</p></div>`,
      )
      .join('')
    w.document.write(
      `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Tài khoản ${esc(className)}</title>` +
        `<style>body{font-family:system-ui,sans-serif;margin:16px}.grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}` +
        `.card{border:1px dashed #555;padding:10px 12px;break-inside:avoid}.card p{margin:2px 0}.name{font-weight:600}` +
        `.hint{font-size:12px;color:#555}b{font-family:ui-monospace,monospace;font-size:15px}</style></head>` +
        `<body><div class="grid">${rows}</div><script>window.onload=()=>window.print()</script></body></html>`,
    )
    w.document.close()
  }

  return (
    <div className="space-y-4">
      <p role="status" className="text-sm text-ink/80">
        Đã tạo <strong>{created}</strong> tài khoản mới
        {existing > 0 && (
          <>
            , thêm <strong>{existing}</strong> học sinh đã có tài khoản
          </>
        )}
        {failed > 0 && (
          <>
            , <strong className="text-status-danger">{failed}</strong> lỗi
          </>
        )}
        .
      </p>

      {hasPasswords && (
        <Alert kind="info">
          <strong>Mật khẩu chỉ hiển thị một lần.</strong> Hãy tải file hoặc in phiếu tài khoản để phát cho học sinh
          trước khi đóng.
        </Alert>
      )}

      <div className="flex flex-wrap gap-2">
        <Button onClick={download}>Tải file CSV</Button>
        <Button variant="secondary" onClick={print}>
          In phiếu tài khoản
        </Button>
      </div>

      <div className="max-h-80 overflow-auto rounded-2xl border border-border-warm">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-kem text-xs text-muted-warm uppercase">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Họ tên</th>
              <th scope="col" className="px-3 py-2 font-medium">Tên đăng nhập / Email</th>
              <th scope="col" className="px-3 py-2 font-medium">Mật khẩu</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-soft">
            {results.map((r, i) => (
              <tr key={i} className={cn(r.status === 'error' && 'bg-status-danger-bg/30')}>
                <td className="px-3 py-2 [overflow-wrap:anywhere]">
                  {r.full_name}
                  {r.student_code && <span className="text-muted-warm"> · {r.student_code}</span>}
                  {r.status === 'error' && r.error && (
                    <p className="text-xs text-status-danger">{RESULT_ERRORS[r.error]}</p>
                  )}
                </td>
                <td className="px-3 py-2 font-mono [overflow-wrap:anywhere]">{r.login}</td>
                <td className="px-3 py-2 font-mono">
                  {r.password ?? (r.status === 'existing' ? <span className="font-sans text-muted-warm">Đã có tài khoản</span> : '')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end border-t border-border-warm pt-4">
        <Button variant="secondary" onClick={onClose}>
          Xong
        </Button>
      </div>
    </div>
  )
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}
