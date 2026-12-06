import dayjs from 'dayjs'
import 'dayjs/locale/vi'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'

dayjs.extend(utc)
dayjs.extend(timezone)
dayjs.locale('vi')

export const VN_TZ = 'Asia/Ho_Chi_Minh'

/** Hiển thị timestamptz theo giờ Việt Nam: dd/MM/yyyy HH:mm */
export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return ''
  return dayjs(value).tz(VN_TZ).format('DD/MM/YYYY HH:mm')
}

/** Chỉ ngày: dd/MM/yyyy */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return ''
  return dayjs(value).tz(VN_TZ).format('DD/MM/YYYY')
}

/** timestamptz → giá trị cho <input type="datetime-local"> theo giờ Việt Nam */
export function toDatetimeLocal(value: string | Date | null | undefined): string {
  if (!value) return ''
  return dayjs(value).tz(VN_TZ).format('YYYY-MM-DDTHH:mm')
}

/** Giá trị <input type="datetime-local"> (hiểu là giờ Việt Nam) → ISO string để lưu */
export function fromDatetimeLocal(value: string): string {
  return dayjs.tz(value, VN_TZ).toISOString()
}

export { dayjs }
