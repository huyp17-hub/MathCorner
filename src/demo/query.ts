// Mô phỏng query builder của supabase-js (PostgREST) đủ cho các truy vấn app đang dùng.
import { randomCode, type Row, type TableName } from './data'
import { canSee, FKS, getCurrentUserId, getDb, saveDb, tableRows } from './db'

export interface PgError {
  message: string
  code?: string
  hint?: string
}
export interface Result<T = unknown> {
  data: T
  error: PgError | null
  count?: number | null
  status: number
}

// ------------------------------------------------------------------ parser cho chuỗi select

type Node =
  | { kind: 'col'; name: string }
  | { kind: 'star' }
  | { kind: 'embed'; alias: string; table: TableName; hint: string | null; inner: boolean; children: Node[] }

function splitTop(s: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of s) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  if (cur.trim()) out.push(cur)
  return out.map((x) => x.trim()).filter(Boolean)
}

export function parseSelect(s: string): Node[] {
  return splitTop(s.replace(/\s+/g, ' ')).map((part): Node => {
    if (part === '*') return { kind: 'star' }
    const m = part.match(/^(?:(\w+):)?(\w+)(?:!(\w+))?\s*\((.*)\)$/s)
    if (m) {
      const [, alias, table, bang, inner] = m
      return {
        kind: 'embed',
        alias: alias ?? table,
        table: table as TableName,
        hint: bang && bang !== 'inner' ? bang : null,
        inner: bang === 'inner',
        children: parseSelect(inner),
      }
    }
    return { kind: 'col', name: part }
  })
}

function relation(parent: string, target: string, hint: string | null): { type: 'one' | 'many'; column: string } {
  const fromParent = FKS.filter((f) => f.table === parent && f.ref === target)
  if (fromParent.length) {
    const fk = (hint && fromParent.find((f) => hint.includes(f.column))) || fromParent[0]
    return { type: 'one', column: fk.column }
  }
  const toParent = FKS.filter((f) => f.table === target && f.ref === parent)
  if (toParent.length) return { type: 'many', column: toParent[0].column }
  throw new Error(`demo: không có quan hệ ${parent} → ${target}`)
}

// ------------------------------------------------------------------ lọc

type Op = 'eq' | 'neq' | 'is' | 'in' | 'gte' | 'lte' | 'gt' | 'lt'
interface Filter {
  path: string[] // ['col'] hoặc ['submissions', 'student_id']
  op: Op
  value: unknown
}

function cmp(a: unknown, b: unknown): number {
  const na = Number(a)
  const nb = Number(b)
  if (typeof a !== 'string' || typeof b !== 'string' || Number.isNaN(na) || Number.isNaN(nb)) {
    if (typeof a === 'number' || typeof b === 'number') return Number(a) - Number(b)
    return String(a).localeCompare(String(b))
  }
  return na - nb
}

function match(row: Row, col: string, op: Op, value: unknown): boolean {
  const v = row[col]
  switch (op) {
    case 'eq':
      return String(v) === String(value)
    case 'neq':
      return String(v) !== String(value)
    case 'is':
      return value === null ? v === null || v === undefined : v === value
    case 'in':
      return (value as unknown[]).map(String).includes(String(v))
    case 'gte':
      return v != null && cmp(v, value) >= 0
    case 'lte':
      return v != null && cmp(v, value) <= 0
    case 'gt':
      return v != null && cmp(v, value) > 0
    case 'lt':
      return v != null && cmp(v, value) < 0
  }
}

// ------------------------------------------------------------------ chiếu cột + embed

const EXCLUDE = Symbol('exclude')

function project(table: string, row: Row, nodes: Node[], filters: Filter[], prefix: string[]): Row | typeof EXCLUDE {
  const out: Row = {}
  for (const n of nodes) {
    if (n.kind === 'star') Object.assign(out, row)
    else if (n.kind === 'col') out[n.name] = row[n.name] ?? null
    else {
      const rel = relation(table, n.table, n.hint)
      const path = [...prefix, n.alias]
      const ownFilters = filters.filter((f) => f.path.length === path.length + 1 && path.every((p, i) => f.path[i] === p))
      if (rel.type === 'many') {
        let rows = tableRows(n.table).filter((r) => r[rel.column] === row.id && canSee(n.table, r))
        for (const f of ownFilters) rows = rows.filter((r) => match(r, f.path[f.path.length - 1], f.op, f.value))
        if (n.children.length === 1 && n.children[0].kind === 'col' && n.children[0].name === 'count') {
          out[n.alias] = [{ count: rows.length }]
        } else {
          const projected = rows.map((r) => project(n.table, r, n.children, filters, path)).filter((r) => r !== EXCLUDE)
          if (n.inner && projected.length === 0) return EXCLUDE
          out[n.alias] = projected
        }
      } else {
        const target = tableRows(n.table).find((r) => r.id === row[rel.column] && canSee(n.table, r))
        const projected = target ? project(n.table, target, n.children, filters, path) : null
        if (n.inner && (projected === null || projected === EXCLUDE)) return EXCLUDE
        out[n.alias] = projected === EXCLUDE ? null : projected
      }
    }
  }
  return out
}

// ------------------------------------------------------------------ giá trị mặc định khi insert

const now = () => new Date().toISOString()
const DEFAULTS: Partial<Record<TableName, () => Row>> = {
  classes: () => ({ id: crypto.randomUUID(), created_at: now(), deleted_at: null, teacher_id: getCurrentUserId(), subject: null, school_year: null }),
  class_members: () => ({ joined_at: now() }),
  assignments: () => ({
    id: crypto.randomUUID(),
    created_at: now(),
    deleted_at: null,
    description: null,
    open_at: now(),
    allow_late: false,
    time_limit_minutes: null,
    max_attempts: 1,
    shuffle: false,
    show_answers: 'after_submit',
    max_score: 10,
  }),
  questions: () => ({ id: crypto.randomUUID(), order_index: 0, points: 1, multiple_correct: false }),
  choices: () => ({ id: crypto.randomUUID(), order_index: 0, is_correct: false }),
  submissions: () => ({ id: crypto.randomUUID(), attempt_no: 1, started_at: now(), submitted_at: null, status: 'in_progress', score: null, teacher_comment: null, essay_text: null }),
  answers: () => ({ id: crypto.randomUUID(), selected_choice_ids: [] }),
  submission_files: () => ({ id: crypto.randomUUID(), created_at: now() }),
  sessions: () => ({ id: crypto.randomUUID(), created_at: now(), period: null, note: null }),
  attendance: () => ({ status: 'present', note: null }),
  parent_links: () => ({ created_at: now() }),
}

/** Mô phỏng trigger phía server */
function beforeInsert(table: TableName, row: Row) {
  if (table === 'classes') {
    const d = getDb()
    let code = randomCode(6)
    while (d.classes.some((c) => c.join_code === code)) code = randomCode(6)
    row.join_code = code
  }
}

// ------------------------------------------------------------------ builder

type Mode = 'select' | 'insert' | 'update' | 'upsert' | 'delete'

export class DemoQuery implements PromiseLike<Result> {
  private mode: Mode = 'select'
  private columns = '*'
  private returning = false
  private filters: Filter[] = []
  private orders: Array<{ col: string; asc: boolean }> = []
  private singleMode: 'one' | 'maybe' | null = null
  private payload: Row | Row[] = {}
  private onConflict: string[] = []
  private countMode = false
  private head = false

  private table: string
  constructor(table: string) {
    this.table = table
  }

  select(columns = '*', opts?: { count?: 'exact'; head?: boolean }) {
    this.columns = columns
    if (this.mode !== 'select') this.returning = true
    if (opts?.count) this.countMode = true
    if (opts?.head) this.head = true
    return this
  }
  insert(values: Row | Row[]) {
    this.mode = 'insert'
    this.payload = values
    return this
  }
  update(values: Row) {
    this.mode = 'update'
    this.payload = values
    return this
  }
  upsert(values: Row | Row[], opts?: { onConflict?: string }) {
    this.mode = 'upsert'
    this.payload = values
    this.onConflict = (opts?.onConflict ?? 'id').split(',').map((s) => s.trim())
    return this
  }
  delete() {
    this.mode = 'delete'
    return this
  }
  private filter(col: string, op: Op, value: unknown) {
    this.filters.push({ path: col.split('.'), op, value })
    return this
  }
  eq(c: string, v: unknown) {
    return this.filter(c, 'eq', v)
  }
  neq(c: string, v: unknown) {
    return this.filter(c, 'neq', v)
  }
  is(c: string, v: unknown) {
    return this.filter(c, 'is', v)
  }
  in(c: string, v: unknown[]) {
    return this.filter(c, 'in', v)
  }
  gte(c: string, v: unknown) {
    return this.filter(c, 'gte', v)
  }
  lte(c: string, v: unknown) {
    return this.filter(c, 'lte', v)
  }
  gt(c: string, v: unknown) {
    return this.filter(c, 'gt', v)
  }
  lt(c: string, v: unknown) {
    return this.filter(c, 'lt', v)
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orders.push({ col, asc: opts?.ascending ?? true })
    return this
  }
  maybeSingle() {
    this.singleMode = 'maybe'
    return this
  }
  single() {
    this.singleMode = 'one'
    return this
  }
  then<A = Result, B = never>(
    ok?: ((r: Result) => A | PromiseLike<A>) | null,
    fail?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return this.run().then(ok, fail)
  }

  private async run(): Promise<Result> {
    // giả lập độ trễ mạng nhỏ để thấy trạng thái "đang tải"
    await new Promise((r) => setTimeout(r, 150 + Math.random() * 200))
    try {
      return this.exec()
    } catch (e) {
      console.error('[demo]', e)
      return { data: null, error: { message: e instanceof Error ? e.message : String(e) }, status: 400 }
    }
  }

  private topFilters() {
    return this.filters.filter((f) => f.path.length === 1)
  }

  private matched(): Row[] {
    let rows = tableRows(this.table).filter((r) => canSee(this.table as TableName, r))
    for (const f of this.topFilters()) rows = rows.filter((r) => match(r, f.path[0], f.op, f.value))
    return rows
  }

  private shape(rows: Row[]): Result {
    const nodes = parseSelect(this.columns)
    let out = rows
      .map((r) => project(this.table, r, nodes, this.filters, []))
      .filter((r): r is Row => r !== EXCLUDE)
    for (const o of [...this.orders].reverse()) {
      out = [...out].sort((a, b) => {
        const x = a[o.col]
        const y = b[o.col]
        if (x == null && y == null) return 0
        if (x == null) return 1
        if (y == null) return -1
        return (o.asc ? 1 : -1) * cmp(x, y)
      })
    }
    if (this.head) return { data: null, error: null, count: out.length, status: 200 }
    if (this.singleMode) {
      if (out.length > 1) return { data: null, error: { message: 'multiple rows', code: 'PGRST116' }, status: 406 }
      if (out.length === 0 && this.singleMode === 'one')
        return { data: null, error: { message: 'no rows', code: 'PGRST116' }, status: 406 }
      return { data: out[0] ?? null, error: null, status: 200 }
    }
    return { data: out, error: null, count: this.countMode ? out.length : null, status: 200 }
  }

  private exec(): Result {
    const d = getDb()
    const table = this.table as TableName
    if (this.mode === 'select') return this.shape(this.matched())

    if (!(table in d)) return { data: null, error: { message: 'permission denied', code: '42501' }, status: 403 }
    const list = d[table]

    if (this.mode === 'insert' || this.mode === 'upsert') {
      const values = Array.isArray(this.payload) ? this.payload : [this.payload]
      const affected: Row[] = []
      for (const v of values) {
        const existing =
          this.mode === 'upsert'
            ? list.find((r) => this.onConflict.every((c) => String(r[c]) === String(v[c])))
            : undefined
        if (existing) {
          Object.assign(existing, v)
          affected.push(existing)
        } else {
          const row = { ...(DEFAULTS[table]?.() ?? {}), ...v }
          beforeInsert(table, row)
          list.push(row)
          affected.push(row)
        }
      }
      saveDb()
      return this.returning ? this.shape(affected) : { data: null, error: null, status: 201 }
    }

    // matched() trả về chính các object trong bảng → sửa / xoá trực tiếp theo tham chiếu
    if (this.mode === 'update') {
      const rows = this.matched()
      for (const r of rows) Object.assign(r, this.payload)
      saveDb()
      return this.returning ? this.shape(rows) : { data: null, error: null, status: 204 }
    }

    // delete
    const rows = this.matched()
    const targets = new Set(rows)
    d[table] = list.filter((r) => !targets.has(r))
    if (table === 'sessions') {
      const ids = new Set(rows.map((r) => r.id))
      d.attendance = d.attendance.filter((a) => !ids.has(a.session_id))
    }
    saveDb()
    return this.returning ? this.shape(rows) : { data: null, error: null, status: 204 }
  }
}
