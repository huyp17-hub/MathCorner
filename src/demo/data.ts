// Dữ liệu mẫu cho chế độ demo (không cần Supabase). Thời gian tính tương đối so với lúc tạo.
import { dayjs, VN_TZ } from '../lib/date'

export type Row = Record<string, unknown>
export type TableName =
  | 'profiles'
  | 'parent_links'
  | 'classes'
  | 'class_members'
  | 'assignments'
  | 'questions'
  | 'choices'
  | 'submissions'
  | 'answers'
  | 'submission_files'
  | 'sessions'
  | 'attendance'

export type Db = Record<TableName, Row[]>

export const DEMO_ACCOUNTS = {
  teacher: 'gv@demo.vn',
  student: 'hs1@demo.vn',
  parent: 'ph1@demo.vn',
} as const

const uuid = () => crypto.randomUUID()
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function randomCode(len: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(len))
  return Array.from(bytes, (b) => CODE_ALPHABET[b % 32]).join('')
}

export function buildSeed(): Db {
  const now = dayjs()
  const iso = (d: dayjs.Dayjs) => d.toISOString()
  const vnDate = (daysAgo: number) => dayjs().tz(VN_TZ).subtract(daysAgo, 'day').format('YYYY-MM-DD')

  const db: Db = {
    profiles: [],
    parent_links: [],
    classes: [],
    class_members: [],
    assignments: [],
    questions: [],
    choices: [],
    submissions: [],
    answers: [],
    submission_files: [],
    sessions: [],
    attendance: [],
  }

  // ------------------------------------------------------------ người dùng
  const profile = (full_name: string, role: string, email: string, extra: Row = {}) => {
    const p = {
      id: uuid(),
      full_name,
      role,
      email,
      student_code: null,
      phone: null,
      parent_link_code: role === 'student' ? randomCode(8) : null,
      created_at: iso(now.subtract(30, 'day')),
      ...extra,
    }
    db.profiles.push(p)
    return p
  }

  const teacher = profile('Trần Thị Mai', 'teacher', DEMO_ACCOUNTS.teacher)
  const names = [
    'Nguyễn Văn An',
    'Nguyễn Thị Bình',
    'Lê Minh Châu',
    'Phạm Quốc Dũng',
    'Hoàng Gia Hân',
    'Vũ Đức Huy',
    'Đặng Thu Hà',
    'Bùi Ngọc Khánh',
    'Đỗ Thanh Lam',
    'Ngô Bảo Long',
    'Trịnh Mai Phương',
  ]
  const students = names.map((n, i) =>
    profile(n, 'student', i < 3 ? `hs${i + 1}@demo.vn` : `hs${randomCode(6).toLowerCase()}@hocsinh.local`, {
      student_code: `HS${String(i + 1).padStart(3, '0')}`,
    }),
  )
  const [hs1, hs2, hs3, hs4, hs5] = students
  const ph1 = profile('Nguyễn Văn Hùng', 'parent', DEMO_ACCOUNTS.parent, { phone: '0912345678' })
  const ph2 = profile('Lê Thị Lan', 'parent', 'ph2@demo.vn', { phone: '0987654321' })
  db.parent_links.push(
    { parent_id: ph1.id, student_id: hs1.id, created_at: iso(now) },
    { parent_id: ph1.id, student_id: hs2.id, created_at: iso(now) },
    { parent_id: ph2.id, student_id: hs3.id, created_at: iso(now) },
  )

  // ------------------------------------------------------------ lớp
  const cls = (name: string, join_code: string) => {
    const c = {
      id: uuid(),
      teacher_id: teacher.id,
      name,
      subject: 'Toán',
      school_year: '2026-2027',
      join_code,
      created_at: iso(now.subtract(30, 'day')),
      deleted_at: null,
    }
    db.classes.push(c)
    return c
  }
  const c1 = cls('Lớp 10A1', 'TOAN10')
  const c2 = cls('Lớp 11B2', 'TOAN11')
  const c1Students = students.slice(0, 8)
  const c2Students = [hs1, ...students.slice(8)]
  for (const s of c1Students) db.class_members.push({ class_id: c1.id, student_id: s.id, joined_at: iso(now.subtract(28, 'day')) })
  for (const s of c2Students) db.class_members.push({ class_id: c2.id, student_id: s.id, joined_at: iso(now.subtract(20, 'day')) })

  // ------------------------------------------------------------ bài tập
  const assignment = (classId: string, a: Row) => {
    const row = {
      id: uuid(),
      class_id: classId,
      description: null,
      allow_late: false,
      time_limit_minutes: null,
      max_attempts: 1,
      shuffle: false,
      show_answers: 'after_submit',
      max_score: 10,
      created_at: iso(now.subtract(10, 'day')),
      deleted_at: null,
      ...a,
    }
    db.assignments.push(row)
    return row as Row & { id: string }
  }

  type Q = { content: string; points: number; multiple?: boolean; choices: Array<[string, boolean]> }
  const addQuestions = (assignmentId: string, qs: Q[]) => {
    const created = qs.map((q, i) => {
      const qid = uuid()
      db.questions.push({
        id: qid,
        assignment_id: assignmentId,
        order_index: i + 1,
        content: q.content,
        points: q.points,
        multiple_correct: !!q.multiple,
      })
      const choiceIds = q.choices.map(([content, is_correct], j) => {
        const id = uuid()
        db.choices.push({ id, question_id: qid, order_index: j + 1, content, is_correct })
        return id
      })
      return { id: qid, choiceIds }
    })
    const total = qs.reduce((s, q) => s + q.points, 0)
    const a = db.assignments.find((x) => x.id === assignmentId)!
    a.max_score = total
    return created
  }

  const quiz1 = assignment(c1.id, {
    title: 'Kiểm tra 15 phút: Mệnh đề và tập hợp',
    description: 'Chọn đáp án đúng. Có câu nhiều đáp án đúng.',
    type: 'quiz',
    open_at: iso(now.subtract(3, 'day')),
    due_at: iso(now.add(2, 'day')),
    time_limit_minutes: 15,
    max_attempts: 2,
    shuffle: true,
    show_answers: 'after_due',
  })
  const q1 = addQuestions(quiz1.id, [
    {
      content: 'Câu nào sau đây là một mệnh đề?',
      points: 3,
      choices: [
        ['Hôm nay trời đẹp quá!', false],
        ['2 + 3 = 6', true],
        ['Bạn có khoẻ không?', false],
        ['x + 1 > 0', false],
      ],
    },
    {
      content: 'Tập hợp A = {x ∈ ℕ | x < 3} có bao nhiêu phần tử?',
      points: 3,
      choices: [
        ['2', false],
        ['3', true],
        ['4', false],
      ],
    },
    {
      content: 'Những số nào sau đây là số nguyên tố?',
      points: 4,
      multiple: true,
      choices: [
        ['2', true],
        ['9', false],
        ['11', true],
        ['15', false],
      ],
    },
  ])

  const essay = assignment(c1.id, {
    title: 'Bài tập về nhà: Hàm số bậc hai',
    description: 'Giải bài 1–5 trang 42 SGK. Có thể chụp ảnh bài làm và tải lên.',
    type: 'essay',
    open_at: iso(now.subtract(7, 'day')),
    due_at: iso(now.subtract(1, 'day')),
    allow_late: true,
    show_answers: 'never',
  })

  const quiz2 = assignment(c1.id, {
    title: 'Luyện tập: Vectơ',
    description: 'Bài luyện tập, làm tối đa 3 lần. Xem đáp án ngay sau khi nộp.',
    type: 'quiz',
    open_at: iso(now.subtract(1, 'day')),
    due_at: iso(now.add(5, 'day')),
    max_attempts: 3,
  })
  addQuestions(quiz2.id, [
    {
      content: 'Cho hình bình hành ABCD. Vectơ nào bằng vectơ AB?',
      points: 2,
      choices: [
        ['Vectơ CD', false],
        ['Vectơ DC', true],
        ['Vectơ BA', false],
        ['Vectơ CB', false],
      ],
    },
    {
      content: 'Tổng AB + BC bằng',
      points: 2,
      choices: [
        ['AC', true],
        ['CA', false],
        ['BD', false],
      ],
    },
    {
      content: 'Những khẳng định nào đúng với mọi vectơ a?',
      points: 3,
      multiple: true,
      choices: [
        ['a + 0 = a', true],
        ['a − a = 0', true],
        ['|a| luôn âm', false],
        ['a + (−a) = 0', true],
      ],
    },
    {
      content: 'Nếu M là trung điểm của AB thì MA + MB bằng',
      points: 3,
      choices: [
        ['AB', false],
        ['2MA', false],
        ['Vectơ không', true],
      ],
    },
  ])

  assignment(c1.id, {
    title: 'Kiểm tra giữa kỳ I',
    type: 'quiz',
    open_at: iso(now.add(3, 'day').hour(7).minute(30)),
    due_at: iso(now.add(3, 'day').hour(8).minute(15)),
    time_limit_minutes: 45,
  })

  const quiz3 = assignment(c2.id, {
    title: 'Ôn tập: Giá trị lượng giác',
    type: 'quiz',
    open_at: iso(now.subtract(2, 'day')),
    due_at: iso(now.add(18, 'hour')),
    time_limit_minutes: 10,
  })
  addQuestions(quiz3.id, [
    {
      content: 'sin 30° bằng',
      points: 5,
      choices: [
        ['1/2', true],
        ['√3/2', false],
        ['1', false],
      ],
    },
    {
      content: 'cos 60° bằng',
      points: 5,
      choices: [
        ['√2/2', false],
        ['1/2', true],
        ['0', false],
      ],
    },
  ])

  // ------------------------------------------------------------ bài nộp
  const submission = (a: Row, s: Row, x: Row) => {
    const row = {
      id: uuid(),
      assignment_id: a.id,
      student_id: s.id,
      attempt_no: 1,
      started_at: iso(now.subtract(1, 'day').subtract(20, 'minute')),
      submitted_at: iso(now.subtract(1, 'day').subtract(8, 'minute')),
      status: 'graded',
      score: null,
      teacher_comment: null,
      essay_text: null,
      ...x,
    }
    db.submissions.push(row)
    return row
  }
  const answer = (sub: Row, qi: number, choiceIdx: number[]) =>
    db.answers.push({
      id: uuid(),
      submission_id: sub.id,
      question_id: q1[qi].id,
      selected_choice_ids: choiceIdx.map((i) => q1[qi].choiceIds[i]),
    })

  const s1 = submission(quiz1, hs1, { score: 6 })
  answer(s1, 0, [1])
  answer(s1, 1, [1])
  answer(s1, 2, [0])
  const s2 = submission(quiz1, hs2, { score: 10 })
  answer(s2, 0, [1])
  answer(s2, 1, [1])
  answer(s2, 2, [0, 2])
  const s3 = submission(quiz1, hs3, { score: 3, started_at: iso(now.subtract(2, 'day')), submitted_at: iso(now.subtract(2, 'day').add(12, 'minute')) })
  answer(s3, 0, [0])
  answer(s3, 1, [1])

  submission(essay, hs1, {
    started_at: iso(now.subtract(3, 'day')),
    submitted_at: iso(now.subtract(3, 'day')),
    score: 8.5,
    teacher_comment: 'Trình bày rõ ràng. Bài 4 cần vẽ đồ thị chính xác hơn.',
    essay_text: 'Bài 1: Đỉnh I(1; −4)...',
  })
  submission(essay, hs2, {
    started_at: iso(now.subtract(10, 'hour')),
    submitted_at: iso(now.subtract(10, 'hour')),
    status: 'late',
    essay_text: 'Bài 1: y = x² − 2x − 3 có trục đối xứng x = 1...',
  })
  submission(essay, hs3, {
    started_at: iso(now.subtract(2, 'day')),
    submitted_at: iso(now.subtract(2, 'day')),
    status: 'submitted',
    essay_text: 'Em làm bài 1 đến bài 5 như sau...',
  })
  submission(essay, students[5], {
    started_at: iso(now.subtract(4, 'day')),
    submitted_at: iso(now.subtract(4, 'day')),
    score: 7,
    teacher_comment: 'Cần trình bày lời giải đầy đủ hơn.',
  })

  // ------------------------------------------------------------ điểm danh
  const session = (classId: string, daysAgo: number, period: string, note: string) => {
    const s = { id: uuid(), class_id: classId, date: vnDate(daysAgo), period, note, created_at: iso(now.subtract(daysAgo, 'day')) }
    db.sessions.push(s)
    return s
  }
  const c1Sessions = [
    session(c1.id, 19, 'Tiết 1-2', 'Mệnh đề'),
    session(c1.id, 16, 'Tiết 3', 'Tập hợp'),
    session(c1.id, 12, 'Tiết 1-2', 'Các phép toán tập hợp'),
    session(c1.id, 9, 'Tiết 3', 'Hàm số'),
    session(c1.id, 5, 'Tiết 1-2', 'Hàm số bậc hai'),
    session(c1.id, 2, 'Tiết 3', 'Vectơ'),
  ]
  // hs4 vắng nhiều, hs5 hay đi muộn, hs2 vắng có phép 1 buổi
  const special: Record<string, Record<number, [string, string | null]>> = {
    [hs4.id]: { 0: ['absent', null], 2: ['absent', null], 3: ['excused', 'Ốm, có giấy phép'], 5: ['absent', null] },
    [hs5.id]: { 1: ['late', 'Muộn 10 phút'], 4: ['late', null] },
    [hs2.id]: { 3: ['excused', 'Đi khám răng'] },
    [students[6].id]: { 5: ['late', null] },
  }
  c1Sessions.forEach((s, i) => {
    for (const st of c1Students) {
      const [status, note] = special[st.id as string]?.[i] ?? ['present', null]
      db.attendance.push({ session_id: s.id, student_id: st.id, status, note })
    }
  })
  const c2Sessions = [session(c2.id, 6, 'Tiết 4', 'Giá trị lượng giác'), session(c2.id, 1, 'Tiết 4', 'Hệ thức lượng')]
  c2Sessions.forEach((s, i) => {
    for (const st of c2Students) {
      db.attendance.push({ session_id: s.id, student_id: st.id, status: i === 1 && st.id === students[9].id ? 'absent' : 'present', note: null })
    }
  })

  return db
}
