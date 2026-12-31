/**
 * Pháo hoa trên canvas: viên pháo bay lên, nổ, các tia chịu lực cản và trọng lực,
 * để lại vệt sáng rồi lấp lánh tắt dần. Trả về hàm dọn dẹp.
 */
type Mau = [h: number, s: number, l: number]

interface Hat {
  x: number
  y: number
  vx: number
  vy: number
  g: number
  /** toạ độ các điểm vệt sáng, xếp x, y liền nhau */
  vet: number[]
  nhip: number
  dai: number
  can: number
}

interface Tia extends Hat {
  m: Mau
  t: number
  song: number
  w: number
  nhay: boolean
}

// vàng, cam, vàng ngà, đỏ cam, hồng đào
const MAU: Mau[] = [[44, 100, 60], [34, 100, 58], [48, 100, 74], [22, 100, 64], [345, 100, 76]]
const R = Math.random
const giua = (a: number, b: number) => a + R() * (b - a)
const chonMau = () => MAU[Math.floor(R() * MAU.length)]

export function batPhaoHoa(cv: HTMLCanvasElement): () => void {
  const ctx = cv.getContext('2d')
  if (!ctx) return () => {}
  const c = ctx
  let W = 0
  let H = 0
  let vien: Hat[] = []
  let tia: Tia[] = []
  let chop: { x: number; y: number; r: number; t: number }[] = []
  let cho = 0.3
  let truoc = 0
  let id = 0
  let thay = true
  const giam = matchMedia('(prefers-reduced-motion: reduce)')

  function doCo() {
    const d = Math.min(devicePixelRatio || 1, 2)
    W = cv.clientWidth
    H = cv.clientHeight
    cv.width = W * d
    cv.height = H * d
    c.setTransform(d, 0, 0, d, 0, 0)
  }

  function ban() {
    const nho = W < 768
    const g = 430
    const y0 = H * 0.75
    const y = giua(48, nho ? 90 : 135)
    const r = R()
    const x = nho ? giua(0.45, 0.92) : r < 0.45 ? giua(0.36, 0.43) : r < 0.8 ? giua(0.6, 0.74) : giua(0.76, 0.93)
    vien.push({ x: W * x, y: y0, vx: giua(-14, 14), vy: -Math.sqrt(2 * g * (y0 - y)), g, vet: [], nhip: 0, dai: 7, can: 0 })
  }

  function no(x: number, y: number) {
    const nho = W < 768
    const kieu = R()
    const lieu = kieu < 0.25
    const vong = kieu > 0.82
    const co = (nho ? 0.62 : 1) * giua(0.8, 1.15)
    const n = Math.round((lieu ? 64 : vong ? 40 : 84) * (nho ? 0.6 : 1))
    const m = lieu ? MAU[0] : chonMau()
    const m2 = R() < 0.4 ? chonMau() : m
    chop.push({ x, y, r: 95 * co, t: 0 })
    for (let i = 0; i < n; i++) {
      // rải đều trên mặt cầu rồi chiếu xuống màn hình: giữa dày, rìa rõ như pháo thật
      const z = vong ? 0 : 1 - (2 * (i + 0.5)) / n
      const a = vong ? (i / n) * 2 * Math.PI : i * 2.39996 + R() * 0.25
      const b = Math.sqrt(1 - z * z)
      const v = (vong ? 165 : lieu ? 150 : 190) * co * giua(0.86, 1.06)
      tia.push({
        x,
        y,
        vx: Math.cos(a) * b * v,
        vy: Math.sin(a) * b * v * (vong ? 0.5 : 1) - 14,
        m: i % 3 ? m : m2,
        t: 0,
        song: giua(0.75, 1.15) * (lieu ? 2.1 : 1.5),
        can: lieu ? 1.5 : 1.75,
        g: lieu ? 52 : 58,
        w: giua(1.3, 2.1) * (nho ? 0.8 : 1),
        nhay: R() < 0.4,
        vet: [],
        nhip: 0,
        dai: lieu ? 11 : 7,
      })
    }
  }

  function buoc(o: Hat, dt: number) {
    o.nhip -= dt
    if (o.nhip <= 0) {
      o.nhip = 0.045
      o.vet.push(o.x, o.y)
      if (o.vet.length > 2 * o.dai) o.vet.splice(0, 2)
    }
    o.vy += o.g * dt
    if (o.can) {
      const k = Math.exp(-o.can * dt)
      o.vx *= k
      o.vy *= k
    }
    o.x += o.vx * dt
    o.y += o.vy * dt
  }

  function tinh(dt: number) {
    cho -= dt
    if (cho <= 0 && vien.length < 3) {
      ban()
      if (R() < 0.3) ban()
      cho = giua(0.9, 2.1)
    }
    vien = vien.filter((o) => {
      buoc(o, dt)
      if (o.vy < -25) return true
      no(o.x, o.y)
      return false
    })
    tia = tia.filter((o) => {
      buoc(o, dt)
      o.t += dt
      return o.t < o.song
    })
    chop = chop.filter((o) => {
      o.t += dt
      return o.t < 0.4
    })
  }

  function veVet(o: Hat, mau: string, w: number, doMo: number) {
    const v = o.vet
    const n = v.length / 2
    for (let i = 0; i < n; i++) {
      const k = (i + 1) / n
      c.strokeStyle = `hsla(${mau},${(doMo * k ** 1.5 * 0.85).toFixed(3)})`
      c.lineWidth = w * (0.35 + 0.65 * k)
      c.beginPath()
      c.moveTo(v[2 * i], v[2 * i + 1])
      if (i < n - 1) c.lineTo(v[2 * i + 2], v[2 * i + 3])
      else c.lineTo(o.x, o.y)
      c.stroke()
    }
  }

  function cham(x: number, y: number, r: number, mau: string | CanvasGradient) {
    c.fillStyle = mau
    c.beginPath()
    c.arc(x, y, r, 0, 2 * Math.PI)
    c.fill()
  }

  function ve() {
    c.clearRect(0, 0, W, H)
    c.globalCompositeOperation = 'lighter'
    for (const o of chop) {
      const k = 1 - o.t / 0.4
      const g = c.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.r)
      g.addColorStop(0, `rgba(255,225,160,${0.45 * k * k})`)
      g.addColorStop(0.25, `rgba(255,190,90,${0.25 * k})`)
      g.addColorStop(1, 'rgba(255,150,60,0)')
      cham(o.x, o.y, o.r, g)
    }
    for (const o of vien) {
      veVet(o, '42,100%,75%', 2.2, 0.9)
      cham(o.x, o.y, 1.8, '#FFF6DC')
    }
    for (const o of tia) {
      const k = o.t / o.song
      let d = (k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55) * Math.min(1, 0.12 + o.t * 5)
      if (o.nhay && k > 0.5) d *= R() < 0.5 ? 0.2 : 1.3
      d = Math.min(d, 1)
      // mới nổ thì trắng, sau mới ngả màu
      const nong = Math.max(0, 1 - k * 5)
      veVet(o, `${o.m[0]},${o.m[1]}%,${o.m[2] + (94 - o.m[2]) * nong}%`, o.w, d)
      cham(o.x, o.y, o.w * 3.2, `hsla(${o.m[0]},100%,60%,${d * 0.13})`)
      cham(o.x, o.y, o.w * 0.6, `hsla(${o.m[0]},100%,82%,${d})`)
    }
    c.globalCompositeOperation = 'source-over'
  }

  function khung(t: number) {
    const dt = Math.min((t - truoc) / 1000, 0.04)
    truoc = t
    tinh(dt)
    ve()
    id = requestAnimationFrame(khung)
  }

  // Chỉ chạy khi nhìn thấy; máy bật "giảm chuyển động" thì vẽ một khung đứng yên
  function chay() {
    cancelAnimationFrame(id)
    if (giam.matches) {
      vien = []
      tia = []
      no(W * 0.33, 75)
      no(W * 0.7, 95)
      for (let i = 0; i < 34; i++)
        for (const o of tia) {
          buoc(o, 1 / 60)
          o.t += 1 / 60
        }
      chop = []
      ve()
      return
    }
    if (thay && !document.hidden) {
      truoc = performance.now()
      id = requestAnimationFrame(khung)
    }
  }

  doCo()
  const ro = new ResizeObserver(() => {
    if (cv.clientWidth === W) return
    doCo()
    if (giam.matches) chay()
  })
  ro.observe(cv)
  const io = new IntersectionObserver((es) => {
    thay = es[es.length - 1].isIntersecting
    chay()
  })
  io.observe(cv)
  document.addEventListener('visibilitychange', chay)
  giam.addEventListener('change', chay)

  return () => {
    cancelAnimationFrame(id)
    ro.disconnect()
    io.disconnect()
    document.removeEventListener('visibilitychange', chay)
    giam.removeEventListener('change', chay)
  }
}
