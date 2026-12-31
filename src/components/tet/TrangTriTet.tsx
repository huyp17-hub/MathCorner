import { useEffect, useRef, type CSSProperties } from 'react'
import { batPhaoHoa } from './phaoHoa'

const DEN: { loai: 'phao' | 'nho' | 'chu'; n: number; day: number; tre: number; chu?: string; lop?: string }[] = [
  { loai: 'phao', n: -2.75, day: 22, tre: -2 },
  { loai: 'nho', n: -2, day: 30, tre: -4 },
  { loai: 'chu', n: -1, day: 46, tre: -1, chu: 'PHÚC', lop: 'd1' },
  { loai: 'chu', n: 0, day: 25, tre: -3, chu: 'LỘC', lop: 'giua' },
  { loai: 'chu', n: 1, day: 46, tre: -5, chu: 'THỌ', lop: 'd3' },
  { loai: 'nho', n: 2, day: 30, tre: -2 },
  { loai: 'phao', n: 2.75, day: 22, tre: -6 },
]

// vị trí (%), thời gian rơi (s), độ trễ (s) của từng cánh hoa
const CANH_HOA = [
  [47, 15, -3], [53, 19, -12], [59, 14, -7], [66, 21, -17], [72, 16, -1],
  [78, 18, -9], [85, 13, -5], [91, 20, -14], [97, 17, -11],
]

/** Nền đỏ, đèn lồng, cành mai/đào và pháo hoa ở đầu trang. Chỉ để trang trí. */
export function TrangTriTet({ className = '' }: { className?: string }) {
  const phaoRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => (phaoRef.current ? batPhaoHoa(phaoRef.current) : undefined), [])

  return (
    <div className={`tet-trangtri ${className}`} aria-hidden="true">
      <div className="tet-nendo" />
      <img className="tet-troi" src="/tet/troi.svg" alt="" />
      <canvas ref={phaoRef} className="tet-phaohoa" />
      <img className="tet-canh trai" src="/tet/canh-mai.svg" alt="" />
      <img className="tet-canh phai" src="/tet/canh-dao.svg" alt="" />
      {DEN.map((d) => (
        <div
          key={d.n}
          className={`tet-den ${d.loai} ${d.lop ?? ''}`}
          style={{ '--n': d.n, animationDelay: `${d.tre}s` } as CSSProperties}
        >
          <div className="day" style={{ height: d.day }} />
          {d.loai === 'chu' ? (
            <svg viewBox="0 0 44 74">
              <image href="/tet/den-chu.svg" width="44" height="74" />
              <text x="22" y="28.5">{d.chu}</text>
            </svg>
          ) : (
            <img src={d.loai === 'phao' ? '/tet/day-phao.svg' : '/tet/den-vang.svg'} alt="" />
          )}
        </div>
      ))}
      {CANH_HOA.map(([x, dai, tre]) => (
        <i
          key={x}
          className="tet-canhhoa"
          style={{ left: `${x}%`, animationDuration: `${dai}s`, animationDelay: `${tre}s` }}
        />
      ))}
    </div>
  )
}
