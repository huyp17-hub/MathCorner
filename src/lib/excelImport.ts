import * as XLSX from 'xlsx'
import type { QuestionFormValues } from './assignmentForm'

export interface ParsedRow {
  row: number
  question: QuestionFormValues | null
  errors: string[]
}

export interface ImportResult {
  questions: QuestionFormValues[]
  rows: ParsedRow[]
  hasErrors: boolean
}

const KIND_MAP: Record<string, QuestionFormValues['kind']> = {
  TN: 'multiple_choice',
  tn: 'multiple_choice',
  DS: 'true_false',
  ds: 'true_false',
  TLN: 'short_answer',
  tln: 'short_answer',
  KT: 'drag_drop',
  kt: 'drag_drop',
}

const DEFAULT_POINTS: Record<QuestionFormValues['kind'], string> = {
  multiple_choice: '0,25',
  true_false: '1',
  short_answer: '0,5',
  drag_drop: '1',
}

const CHOICE_COLS = ['A', 'B', 'C', 'D', 'E', 'F'] as const

function str(v: unknown): string {
  if (v == null) return ''
  return String(v).trim()
}

function parseTFAnswer(raw: string): boolean[] | null {
  const s = raw.toUpperCase().replace(/\s/g, '')
  const result: boolean[] = []
  for (const ch of s) {
    if (ch === 'Đ' || ch === 'D' || ch === 'T') result.push(true)
    else if (ch === 'S' || ch === 'F') result.push(false)
    else return null
  }
  return result.length > 0 ? result : null
}

export function parseExcelFile(buffer: ArrayBuffer): ImportResult {
  const wb = XLSX.read(buffer, { type: 'array' })
  const sheet = wb.Sheets[wb.SheetNames[0]]
  if (!sheet) return { questions: [], rows: [], hasErrors: true }

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' })
  const parsed: ParsedRow[] = []

  for (let i = 0; i < rawRows.length; i++) {
    const r = rawRows[i]
    const rowNum = i + 2
    const errors: string[] = []

    const kindRaw = str(r['Loại'] ?? r['loại'] ?? r['loai'] ?? r['Type'] ?? r['type'])
    const kind = KIND_MAP[kindRaw]
    if (!kindRaw) {
      errors.push('Thiếu cột "Loại" (TN / DS / TLN / KT)')
    } else if (!kind) {
      errors.push(`Loại "${kindRaw}" không hợp lệ. Dùng: TN, DS, TLN, KT`)
    }

    const content = str(r['Câu hỏi'] ?? r['Câu Hỏi'] ?? r['cau hoi'] ?? r['Question'] ?? r['question'])
    if (!content) errors.push('Thiếu nội dung câu hỏi')

    const answerRaw = str(r['Đáp án'] ?? r['Đáp Án'] ?? r['dap an'] ?? r['Answer'] ?? r['answer'])
    const explanation = str(r['Lời giải'] ?? r['Lời Giải'] ?? r['loi giai'] ?? r['Explanation'] ?? r['explanation'])
    const pointsRaw = str(r['Điểm'] ?? r['diem'] ?? r['Points'] ?? r['points'])

    const choices: string[] = []
    for (const col of CHOICE_COLS) {
      const v = str(r[col])
      if (v) choices.push(v)
    }

    if (!kind || !content) {
      parsed.push({ row: rowNum, question: null, errors })
      continue
    }

    const points = pointsRaw ? pointsRaw.replace('.', ',') : DEFAULT_POINTS[kind]

    let question: QuestionFormValues | null = null

    if (kind === 'multiple_choice') {
      if (choices.length < 2) {
        errors.push('Cần ít nhất 2 phương án (cột A, B, C, D)')
      }
      if (!answerRaw) {
        errors.push('Thiếu đáp án')
      }
      const correctLetters = answerRaw.toUpperCase().split(/[,;\s]+/).filter(Boolean)
      const multipleCorrect = correctLetters.length > 1

      const formChoices = choices.map((c, ci) => ({
        content: c,
        is_correct: correctLetters.includes(CHOICE_COLS[ci]),
      }))

      const correctCount = formChoices.filter((c) => c.is_correct).length
      if (correctCount === 0 && answerRaw) {
        errors.push(`Đáp án "${answerRaw}" không trỏ tới phương án nào`)
      }

      if (errors.length === 0) {
        question = {
          kind,
          content,
          points,
          explanation,
          multiple_correct: multipleCorrect,
          choices: formChoices,
          answers: [],
          dragChoices: [],
        }
      }
    } else if (kind === 'true_false') {
      if (choices.length < 1) {
        errors.push('Cần ít nhất 1 ý (cột A, B, C, D)')
      }
      if (!answerRaw) {
        errors.push('Thiếu đáp án dạng Đ/S (VD: ĐSĐS)')
      }
      const tfAnswers = answerRaw ? parseTFAnswer(answerRaw) : null
      if (answerRaw && !tfAnswers) {
        errors.push(`Đáp án "${answerRaw}" không hợp lệ. Dùng Đ/S hoặc T/F`)
      }
      if (tfAnswers && tfAnswers.length !== choices.length) {
        errors.push(`Số ký tự Đ/S (${tfAnswers.length}) khác số ý (${choices.length})`)
      }

      if (errors.length === 0 && tfAnswers) {
        question = {
          kind,
          content,
          points,
          explanation,
          multiple_correct: false,
          choices: choices.map((c, ci) => ({
            content: c,
            is_correct: tfAnswers[ci] ?? false,
          })),
          answers: [],
          dragChoices: [],
        }
      }
    } else if (kind === 'short_answer') {
      if (!answerRaw) {
        errors.push('Thiếu đáp án')
      }
      const answers = answerRaw.split('|').map((a) => a.trim()).filter(Boolean)
      if (answerRaw && answers.length === 0) {
        errors.push('Đáp án trống')
      }

      if (errors.length === 0) {
        question = {
          kind,
          content,
          points,
          explanation,
          multiple_correct: false,
          choices: [],
          answers: answers.map((v) => ({ value: v })),
          dragChoices: [],
        }
      }
    } else if (kind === 'drag_drop') {
      const blanks = [...content.matchAll(/\[\[(\d+)\]\]/g)].map((m) => Number(m[1]))
      if (blanks.length === 0) {
        errors.push('Nội dung câu kéo thả cần có ô trống dạng [[1]], [[2]]…')
      }
      const answerParts = answerRaw.split(',').map((a) => a.trim()).filter(Boolean)
      if (choices.length < 1 && answerParts.length < 1) {
        errors.push('Cần ít nhất 1 phương án')
      }

      if (errors.length === 0) {
        const correctMap = new Map<number, string>()
        answerParts.forEach((letter, bi) => {
          const col = CHOICE_COLS.indexOf(letter.toUpperCase() as typeof CHOICE_COLS[number])
          if (col >= 0 && col < choices.length) {
            correctMap.set(bi + 1, choices[col])
          }
        })

        const finalDragChoices = choices.map((c) => {
          const blankEntry = [...correctMap.entries()].find(([, v]) => v === c)
          return {
            content: c,
            blank_no: blankEntry ? String(blankEntry[0]) : '',
          }
        })

        question = {
          kind,
          content,
          points,
          explanation,
          multiple_correct: false,
          choices: [],
          answers: [],
          dragChoices: finalDragChoices,
        }
      }
    }

    parsed.push({ row: rowNum, question, errors })
  }

  const questions = parsed.filter((p) => p.question !== null).map((p) => p.question!)
  const hasErrors = parsed.some((p) => p.errors.length > 0)
  return { questions, rows: parsed, hasErrors }
}

export function generateTemplateWorkbook(): XLSX.WorkBook {
  const wb = XLSX.utils.book_new()
  const data = [
    ['Loại', 'Câu hỏi', 'A', 'B', 'C', 'D', 'Đáp án', 'Lời giải', 'Điểm'],
    ['TN', 'Phương trình $x^2 - 5x + 6 = 0$ có nghiệm là:', 'x = 1; x = 6', 'x = 2; x = 3', 'x = -2; x = -3', 'x = 1; x = -6', 'B', 'Phân tích: $(x-2)(x-3)=0$', '0,25'],
    ['TN', 'Số nguyên tố nhỏ nhất là:', '0', '1', '2', '3', 'C', '', '0,25'],
    ['DS', 'Cho hàm số $f(x) = x^2$. Xét tính đúng sai:', '$f(0) = 0$', '$f(-1) = -1$', '$f(2) = 4$', '$f$ là hàm chẵn', 'ĐSĐĐ', '', '1'],
    ['TLN', 'Tính $\\sqrt{144}$ = ?', '', '', '', '', '12', '', '0,5'],
    ['TLN', 'Tính $\\frac{1}{2} + \\frac{1}{3}$ = ?', '', '', '', '', '5/6|0,833', 'Quy đồng mẫu', '0,5'],
  ]
  const ws = XLSX.utils.aoa_to_sheet(data)
  ws['!cols'] = [
    { wch: 6 },
    { wch: 45 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
    { wch: 12 },
    { wch: 30 },
    { wch: 8 },
  ]
  XLSX.utils.book_append_sheet(wb, ws, 'CauHoi')
  return wb
}

export function downloadTemplate() {
  const wb = generateTemplateWorkbook()
  XLSX.writeFile(wb, 'mau-cau-hoi.xlsx')
}
