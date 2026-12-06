import { useCallback } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { QuizReviewView } from '../../components/assignments/QuizReviewView'
import { ErrorState, LoadingBlock, Skeleton } from '../../components/StateViews'
import { Alert } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { getQuizReview } from '../../lib/api/assignments'

export default function QuizReviewPage() {
  const { assignmentId = '', submissionId = '' } = useParams()
  const location = useLocation()
  const state = location.state as { justSubmitted?: boolean; auto?: boolean } | null
  const loader = useCallback(() => getQuizReview(submissionId), [submissionId])
  const { data, error, loading, reload } = useAsyncData(loader)

  return (
    <>
      <Link to={`/student/assignments/${assignmentId}`} className="text-sm text-muted-warm hover:text-ink hover:underline">
        ← Về bài tập
      </Link>
      <h1 className="mt-2 mb-4 text-xl font-bold text-ink">Kết quả bài làm</h1>

      {state?.justSubmitted && (
        <div className="mb-4">
          <Alert kind="success">
            {state.auto ? 'Hết giờ — bài của em đã được tự động nộp.' : 'Em đã nộp bài thành công.'}
          </Alert>
        </div>
      )}

      {loading && !data ? (
        <LoadingBlock label="Đang tải kết quả…">
          <Skeleton className="h-24" />
          <Skeleton className="mt-4 h-48" />
        </LoadingBlock>
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        data && <QuizReviewView review={data} />
      )}
    </>
  )
}
