// Chạy migration + seed + test RLS trên PGlite (Postgres chạy trong Node),
// không cần Docker hay project Supabase thật.
//   npm run test:db
// supabase_stub.sql giả lập tối thiểu phần auth/storage/roles của Supabase.
// Đây là kiểm tra nhanh; vẫn nên chạy rls_test.sql trên Supabase thật trước khi deploy.
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const testsDir = dirname(fileURLToPath(import.meta.url))
const supabaseDir = join(testsDir, '..')
const read = (...p) => readFileSync(join(...p), 'utf8')

let pass = 0
const otherNotices = []
const db = await PGlite.create({ extensions: { pgcrypto } })

async function run(label, sql) {
  try {
    await db.exec(sql, {
      onNotice: (n) => {
        if (n.message?.startsWith('PASS')) pass++
        else otherNotices.push(n.message)
      },
    })
    console.log(`OK    ${label}`)
  } catch (e) {
    console.error(`ERROR ${label}: ${e.message}`)
    if (e.where) console.error(`      where: ${e.where}`)
    throw e
  }
}

try {
  await run('supabase stub', read(testsDir, 'supabase_stub.sql'))
  const migDir = join(supabaseDir, 'migrations')
  for (const f of readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort()) {
    await run(`migration ${f}`, read(migDir, f))
  }
  await run('seed.sql', read(supabaseDir, 'seed.sql'))
  await run('seed.sql (chạy lại — kiểm tra idempotent)', read(supabaseDir, 'seed.sql'))
  await run('tests/rls_test.sql', read(testsDir, 'rls_test.sql'))
  console.log(`\n${pass} kiểm tra PASS`)
  if (otherNotices.length) console.log(otherNotices.join('\n'))
} catch {
  console.error(`\nDừng sau ${pass} kiểm tra PASS.`)
  process.exitCode = 1
} finally {
  await db.close()
}
