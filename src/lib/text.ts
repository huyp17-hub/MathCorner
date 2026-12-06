/** Bỏ dấu tiếng Việt + chữ thường, để tìm kiếm không phân biệt dấu */
export function normalizeSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim()
}

/** Chuỗi an toàn cho tên file: "Lớp 10A1" → "lop-10a1" */
export function slugify(s: string, fallback = 'file'): string {
  return normalizeSearch(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || fallback
}
