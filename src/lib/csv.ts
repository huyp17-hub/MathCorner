// Đọc danh sách học sinh dán từ Excel / file CSV, và xuất CSV mở được bằng Excel.

export interface StudentDraft {
  /** Số dòng trong dữ liệu gốc (bắt đầu từ 1) */
  line: number
  full_name: string
  student_code: string
  email: string
  error: string | null
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).slice(0, 20).join('\n')
  if (sample.includes('\t')) return '\t' // dán từ Excel / Google Sheets
  const semicolons = (sample.match(/;/g) ?? []).length
  const commas = (sample.match(/,/g) ?? []).length
  return semicolons > commas ? ';' : ','
}

/** Tách CSV có hỗ trợ ngoặc kép ("Nguyễn, Văn A"). */
export function parseDelimited(text: string, delimiter = detectDelimiter(text)): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  const src = text.replace(/^﻿/, '')

  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"' && field === '') {
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  row.push(field)
  rows.push(row)

  return rows
    .map((r) => r.map((c) => c.trim()))
    .filter((r) => r.some((c) => c !== ''))
}

// Ô tiêu đề: bắt đầu bằng một từ khoá cột (VD "Họ tên", "Mã HS", "Email (không bắt buộc)")
const HEADER_CELL_RE = /^(stt|số tt|họ|tên|name|full ?name|mã|code|student|email|e-mail)(\s|$|\(|\/|_)/iu
// Dòng chỉ 1 ô: phải khớp nguyên văn, tránh nhầm học sinh tên "Mã Văn A" là tiêu đề
const HEADER_SINGLE_RE = /^(họ( và)? tên|họ tên học sinh|tên|name|full ?name)$/iu

function isHeaderRow(row: string[]): boolean {
  const cells = row.filter((c) => c !== '')
  if (cells.length === 0) return false
  if (cells.length === 1) return HEADER_SINGLE_RE.test(cells[0])
  return cells.every((c) => HEADER_CELL_RE.test(c))
}

/**
 * Cột chấp nhận: Họ tên, [Mã HS], [Email]. Tự bỏ dòng tiêu đề và cột STT nếu có.
 */
export function parseStudentList(text: string): StudentDraft[] {
  let rows = parseDelimited(text)
  let lineOffset = 1

  if (rows.length && isHeaderRow(rows[0])) {
    rows = rows.slice(1)
    lineOffset = 2
  }

  // Cột đầu toàn số (STT) và có cột sau → bỏ cột đầu
  if (rows.length && rows.every((r) => r.length >= 2 && /^\d+\.?$/.test(r[0]))) {
    rows = rows.map((r) => r.slice(1))
  }

  const seenCodes = new Set<string>()
  const seenEmails = new Set<string>()

  return rows.map((cols, i) => {
    const [fullName = '', second = '', third = ''] = cols
    // Cho phép "Họ tên, Email" (cột 2 là email)
    const secondIsEmail = EMAIL_RE.test(second)
    const studentCode = secondIsEmail ? '' : second
    const email = (secondIsEmail ? second : third).toLowerCase()

    let error: string | null = null
    if (!fullName) error = 'Thiếu họ tên'
    else if (fullName.length > 100) error = 'Họ tên quá dài'
    else if (studentCode.length > 30) error = 'Mã học sinh quá dài (tối đa 30 ký tự)'
    else if (email && !EMAIL_RE.test(email)) error = 'Email không hợp lệ'
    else if (studentCode && seenCodes.has(studentCode.toLowerCase())) error = 'Trùng mã học sinh trong danh sách'
    else if (email && seenEmails.has(email)) error = 'Trùng email trong danh sách'

    if (studentCode) seenCodes.add(studentCode.toLowerCase())
    if (email) seenEmails.add(email)

    return {
      line: i + lineOffset,
      full_name: fullName.replace(/\s+/g, ' '),
      student_code: studentCode,
      email,
      error,
    }
  })
}

/** Tạo nội dung CSV (UTF-8 có BOM để Excel hiển thị đúng tiếng Việt). */
export function toCsv(rows: Array<Array<string | number | null | undefined>>): string {
  const escape = (v: string | number | null | undefined) => {
    const s = v == null ? '' : String(v)
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return '﻿' + rows.map((r) => r.map(escape).join(',')).join('\r\n')
}

export function downloadTextFile(fileName: string, content: string, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
