/** Giao thừa Đinh Mùi: 0h mùng 1 (06/02/2027), giờ Việt Nam */
export const GIAO_THUA = Date.parse('2027-02-06T00:00:00+07:00')
/** Hết rằm tháng Giêng (20/02/2027) giao diện tự trở về bình thường */
const HET_TET = Date.parse('2027-02-21T00:00:00+07:00')

export function dangTet(): boolean {
  return Date.now() < HET_TET
}
