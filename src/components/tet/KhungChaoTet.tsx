import { useEffect, useState } from 'react'
import { dangTet, GIAO_THUA } from '../../lib/tet'
import canhNha from './canh-nha.svg?raw'

/** Khung lời chào Tết kèm đếm ngược tới giao thừa; qua giao thừa thì thành lời chúc. */
export function KhungChaoTet() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(t)
  }, [])

  if (!dangTet()) return null

  const phut = Math.floor((GIAO_THUA - now) / 60_000)
  const conCho = now < GIAO_THUA
  const dem = [
    [Math.floor(phut / 1440), 'ngày'],
    [Math.floor((phut % 1440) / 60), 'giờ'],
    [phut % 60, 'phút'],
  ]

  return (
    <section className="tet-chao" aria-label="Lời chào Tết">
      <div className="loi">
        <h2>{conCho ? 'Sắp Tết rồi!' : 'Chúc mừng năm mới!'}</h2>
        <p>
          {conCho
            ? 'Làm nốt bài, dọn góc học tập, rồi về gói bánh chưng cùng cả nhà nhé.'
            : 'Chúc bạn và cả nhà một năm Đinh Mùi ấm áp, vui khoẻ và học thật tốt.'}
        </p>
        {conCho && (
          <div className="dem tabular-nums">
            {dem.map(([so, donVi]) => (
              <div key={donVi}>
                <b>{so}</b>
                <span>{donVi}</span>
              </div>
            ))}
            <small>
              nữa là giao thừa
              <br />
              Đinh Mùi 2027
            </small>
          </div>
        )}
      </div>
      {/* Hình tĩnh nằm trong mã nguồn, không chứa dữ liệu người dùng */}
      <div className="canh" dangerouslySetInnerHTML={{ __html: canhNha }} />
    </section>
  )
}
