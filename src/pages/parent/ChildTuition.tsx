import { useCallback, useMemo, useState } from 'react'
import { ChildSelector } from '../../components/ChildSelector'
import { PageHeader } from '../../components/PageHeader'
import { EmptyState, ErrorState, Skeleton } from '../../components/StateViews'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useChildContext } from '../../hooks/useChildContext'
import { getChildClasses, getChildTuition, type ChildClass } from '../../lib/api/parents'
import { cn } from '../../lib/cn'
import { dayjs } from '../../lib/date'

function formatVND(n: number): string {
  return new Intl.NumberFormat('vi-VN').format(n) + ' đ'
}

export default function ChildTuition() {
  const { selected } = useChildContext()
  const [month, setMonth] = useState(dayjs().format('YYYY-MM'))

  const classLoader = useCallback(
    () => (selected ? getChildClasses(selected.student_id) : Promise.resolve([])),
    [selected],
  )
  const { data: classes } = useAsyncData(classLoader)

  if (!selected) {
    return (
      <>
        <PageHeader title="Học phí" />
        <EmptyState title="Chưa chọn con">Vui lòng liên kết con trước.</EmptyState>
      </>
    )
  }

  return (
    <>
      <PageHeader title="Học phí" />
      <ChildSelector />

      <div className="mb-4 flex items-center gap-3">
        <label htmlFor="month" className="text-sm font-medium text-ink">Tháng</label>
        <input
          id="month"
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded-xl border border-border-warm bg-white px-3 py-2 text-sm text-ink focus:border-coral focus:outline-none focus:ring-2 focus:ring-coral/30"
        />
      </div>

      {classes && classes.length === 0 && (
        <EmptyState title="Con chưa tham gia lớp nào" />
      )}

      {classes?.map((cls) => (
        <ClassTuitionCard key={cls.id} cls={cls} studentId={selected.student_id} month={month} />
      ))}
    </>
  )
}

function ClassTuitionCard({ cls, studentId, month }: { cls: ChildClass; studentId: string; month: string }) {
  const loader = useCallback(
    () => getChildTuition(cls.id, `${month}-01`),
    [cls.id, month],
  )
  const { data, error, loading } = useAsyncData(loader)

  const row = useMemo(() => data?.find((r) => r.student_id === studentId), [data, studentId])

  return (
    <div className="mb-4 rounded-[2rem] border border-border-warm bg-white p-4 shadow-[0_4px_20px_-2px_rgba(0,0,0,.05)]">
      <h3 className="mb-3 font-bold text-ink">{cls.name}</h3>

      {loading ? (
        <Skeleton className="h-20" />
      ) : error ? (
        <ErrorState message={typeof error === 'string' ? error : 'Không tải được dữ liệu.'} />
      ) : !row ? (
        <p className="text-sm text-muted-warm">Không có dữ liệu học phí tháng này.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {row.billing_mode === 'package' ? (
            <>
              <Info label="Đã mua" value={`${row.sessions_purchased} buổi`} />
              <Info label="Đã dùng" value={`${row.sessions_used_total} buổi`} />
              <Info
                label="Còn lại"
                value={`${row.sessions_remaining} buổi`}
                className={row.low_sessions ? 'text-status-danger' : undefined}
              />
              {row.low_sessions && (
                <div className="col-span-2 sm:col-span-4">
                  <p className="rounded-xl bg-status-danger-bg px-3 py-2 text-sm font-medium text-status-danger">
                    Sắp hết gói — còn {row.sessions_remaining} buổi
                  </p>
                </div>
              )}
            </>
          ) : (
            <>
              <Info label="Số buổi tháng này" value={`${row.sessions_in_month}`} />
              <Info label="Vắng" value={`${row.absent_in_month}`} />
              <Info label="Phải đóng" value={formatVND(row.amount_due_month)} />
              <Info label="Đã đóng" value={formatVND(row.paid_month)} />
            </>
          )}
          {row.balance < 0 && (
            <div className="col-span-2 sm:col-span-4">
              <p className="rounded-xl bg-status-warning-bg px-3 py-2 text-sm font-medium text-status-warning">
                Còn nợ: {formatVND(Math.abs(row.balance))}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Info({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="rounded-xl border border-border-warm bg-kem p-3">
      <p className="text-xs text-muted-warm">{label}</p>
      <p className={cn('mt-0.5 text-lg font-bold tabular-nums', className ?? 'text-ink')}>{value}</p>
    </div>
  )
}
