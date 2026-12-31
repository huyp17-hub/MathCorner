import type { ReactNode } from 'react'

const net = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinejoin: 'round',
  strokeLinecap: 'round',
} as const

function Khung({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true">
      {children}
    </svg>
  )
}

/** Biểu tượng menu bản Tết: mái đình, sách, lịch, đèn lồng */
export const BIEU_TUONG_TET = {
  nha: (
    <Khung>
      <path d="M2 11Q8 9 12 3 16 9 22 11L20 13H4Z" fill="currentColor" />
      <path d="M6 13V20H18V13M12 20V15" fill="none" stroke="currentColor" strokeWidth="2" />
    </Khung>
  ),
  bai: (
    <Khung>
      <path {...net} d="M12 6Q8 3 3 4V18Q8 17 12 20 16 17 21 18V4Q16 3 12 6ZM12 6V20" />
    </Khung>
  ),
  lich: (
    <Khung>
      <path {...net} d="M4 6H20V20H4ZM8 3V7M16 3V7M8.5 13.5L11 16 16 11" />
    </Khung>
  ),
  den: (
    <Khung>
      <path {...net} d="M12 1V4M8 4H16M8 17H16M10 18V22M14 18V22" />
      <ellipse cx="12" cy="10.5" rx="9" ry="6.5" fill="currentColor" />
    </Khung>
  ),
}
