/** Logo "Bạn π": bản thường màu san hô, bản Tết màu vàng cài hoa đào */
export function Logo({ tet = false, className }: { tet?: boolean; className?: string }) {
  const mau = tet ? '#F7C948' : '#F0746A'
  const net = tet ? '#6B1011' : '#4A1512'
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      overflow="visible"
      aria-hidden="true"
    >
      <path d="M21 28V53M43 28V45Q43 53 51 53" stroke={mau} strokeWidth="11" />
      <rect x="5" y="10" width="54" height="25" rx="12.5" fill={mau} />
      <circle cx="23" cy="21" r="3.2" fill={net} />
      <circle cx="41" cy="21" r="3.2" fill={net} />
      <path d="M28 25.5Q32 30 36 25.5" stroke={net} strokeWidth="2.6" />
      <g fill={tet ? '#F08A5D' : '#FFC4BC'}>
        <circle cx="16" cy="26.5" r="2.8" />
        <circle cx="48" cy="26.5" r="2.8" />
      </g>
      {tet && <image href="/tet/hoa-dao.svg" x="40" y="0" width="22" height="22" />}
    </svg>
  )
}
