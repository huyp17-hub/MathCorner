export type NenKieu = 'hong' | 'tron'

export function NenTrangTri({ kieu = 'hong' }: { kieu?: NenKieu }) {
  if (kieu === 'tron') {
    return (
      <div
        className="pointer-events-none fixed inset-0 z-0"
        aria-hidden="true"
        style={{ backgroundColor: 'var(--color-kem)' }}
      />
    )
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
      <div
        className="absolute inset-0"
        style={{
          background: 'linear-gradient(135deg, #FFF1EC 0%, #FDFCF8 40%, #FFE4E1 100%)',
        }}
      />
      {/* Blob hồng góc trên trái */}
      <div
        className="absolute -left-20 -top-20 size-[420px] rounded-full opacity-40 blur-[100px]"
        style={{ background: '#FFB7B2' }}
      />
      {/* Blob hồng góc dưới phải */}
      <div
        className="absolute -bottom-16 -right-16 size-[360px] rounded-full opacity-30 blur-[90px]"
        style={{ background: '#FF8F85' }}
      />
    </div>
  )
}
