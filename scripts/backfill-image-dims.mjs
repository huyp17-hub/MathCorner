#!/usr/bin/env node
/**
 * Cập nhật kích thước ảnh (#w=&h=) cho các câu hỏi đã có ảnh nhưng chưa có thông tin kích thước.
 *
 * Chạy:  node scripts/backfill-image-dims.mjs
 *
 * Cần biến môi trường:
 *   SUPABASE_URL          — URL project Supabase
 *   SUPABASE_SERVICE_KEY   — service role key (chỉ dùng cho script, không commit)
 *
 * Script quét bảng questions, choices, question_groups, question_solutions
 * tìm markdown image `![...](url)` chưa có `#w=&h=`, tải ảnh để đọc kích thước,
 * rồi cập nhật URL thành `url#w=W&h=H`.
 */

import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY
if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Cần đặt SUPABASE_URL và SUPABASE_SERVICE_KEY')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)

const IMG_RE = /!\[([^\]]*)\]\(([^)]+)\)/g
const HAS_DIMS = /#w=\d+&h=\d+/

async function fetchImageDims(url) {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const buf = await res.arrayBuffer()

    // PNG: width at bytes 16-19, height at bytes 20-23
    const view = new DataView(buf)
    if (view.getUint8(0) === 0x89 && view.getUint8(1) === 0x50) {
      return { w: view.getUint32(16), h: view.getUint32(20) }
    }
    // JPEG: scan for SOF0 marker (0xFF 0xC0)
    if (view.getUint8(0) === 0xFF && view.getUint8(1) === 0xD8) {
      let offset = 2
      while (offset < buf.byteLength - 10) {
        if (view.getUint8(offset) !== 0xFF) break
        const marker = view.getUint8(offset + 1)
        if (marker === 0xC0 || marker === 0xC2) {
          const h = view.getUint16(offset + 5)
          const w = view.getUint16(offset + 7)
          return { w, h }
        }
        const len = view.getUint16(offset + 2)
        offset += 2 + len
      }
    }
    // WebP: RIFF header, VP8 chunk
    if (buf.byteLength > 30) {
      const text = new TextDecoder().decode(new Uint8Array(buf, 0, 4))
      if (text === 'RIFF') {
        const webp = new TextDecoder().decode(new Uint8Array(buf, 8, 4))
        if (webp === 'WEBP') {
          const chunk = new TextDecoder().decode(new Uint8Array(buf, 12, 4))
          if (chunk === 'VP8 ') {
            const w = (view.getUint16(26, true) & 0x3FFF)
            const h = (view.getUint16(28, true) & 0x3FFF)
            return { w, h }
          }
        }
      }
    }
    return null
  } catch {
    return null
  }
}

function replaceImageUrls(text, dimsMap) {
  return text.replace(IMG_RE, (match, alt, url) => {
    if (HAS_DIMS.test(url)) return match
    const dims = dimsMap.get(url)
    if (!dims) return match
    return `![${alt}](${url}#w=${dims.w}&h=${dims.h})`
  })
}

function extractImageUrls(text) {
  const urls = []
  for (const m of text.matchAll(IMG_RE)) {
    if (!HAS_DIMS.test(m[2])) urls.push(m[2])
  }
  return urls
}

async function processTable(table, contentColumns) {
  console.log(`\n--- ${table} ---`)
  const pk = table === 'question_solutions' ? 'question_id' : 'id'
  const { data, error } = await supabase.from(table).select([pk, ...contentColumns].join(','))
  if (error) {
    console.error(`  Lỗi đọc ${table}:`, error.message)
    return 0
  }

  // Collect all image URLs
  const allUrls = new Set()
  for (const row of data) {
    for (const col of contentColumns) {
      if (row[col]) extractImageUrls(row[col]).forEach((u) => allUrls.add(u))
    }
  }
  if (allUrls.size === 0) {
    console.log('  Không có ảnh cần cập nhật.')
    return 0
  }
  console.log(`  Tìm thấy ${allUrls.size} ảnh chưa có kích thước, đang tải...`)

  // Fetch dimensions
  const dimsMap = new Map()
  let fetched = 0
  for (const url of allUrls) {
    const dims = await fetchImageDims(url)
    if (dims) dimsMap.set(url, dims)
    fetched++
    if (fetched % 10 === 0) process.stdout.write(`  ${fetched}/${allUrls.size}\r`)
  }
  console.log(`  Đọc được kích thước ${dimsMap.size}/${allUrls.size} ảnh.`)

  // Update rows
  let updated = 0
  for (const row of data) {
    const patch = {}
    let changed = false
    for (const col of contentColumns) {
      if (!row[col]) continue
      const newVal = replaceImageUrls(row[col], dimsMap)
      if (newVal !== row[col]) {
        patch[col] = newVal
        changed = true
      }
    }
    if (changed) {
      const { error: ue } = await supabase.from(table).update(patch).eq(pk, row[pk])
      if (ue) console.error(`  Lỗi cập nhật ${table} ${row[pk]}:`, ue.message)
      else updated++
    }
  }
  console.log(`  Đã cập nhật ${updated} dòng.`)
  return updated
}

async function main() {
  console.log('Backfill kích thước ảnh trong câu hỏi...')
  let total = 0
  total += await processTable('questions', ['content'])
  total += await processTable('choices', ['content'])
  total += await processTable('question_groups', ['content'])
  total += await processTable('question_solutions', ['explanation'])
  console.log(`\nXong! Tổng cộng cập nhật ${total} dòng.`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
