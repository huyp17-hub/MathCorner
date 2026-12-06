import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { AppLayout } from './components/AppLayout'
import { Button, FullPageSpinner } from './components/ui'
import { useAuth } from './hooks/useAuth'
import type { Role } from './lib/types'
import NotFound from './pages/NotFound'

// Tải trang theo nhu cầu để giảm dung lượng tải lần đầu (quan trọng trên điện thoại).
const Login = lazy(() => import('./pages/auth/Login'))
const Register = lazy(() => import('./pages/auth/Register'))
const TeacherDashboard = lazy(() => import('./pages/teacher/Dashboard'))
const TeacherClasses = lazy(() => import('./pages/teacher/Classes'))
const ClassLayout = lazy(() => import('./pages/teacher/ClassLayout'))
const ClassStudents = lazy(() => import('./pages/teacher/ClassStudents'))
const ClassAttendance = lazy(() => import('./pages/teacher/ClassAttendance'))
const TakeAttendance = lazy(() => import('./pages/teacher/TakeAttendance'))
const ClassAssignments = lazy(() => import('./pages/teacher/ClassAssignments'))
const AssignmentEditor = lazy(() => import('./pages/teacher/AssignmentEditor'))
const AssignmentResults = lazy(() => import('./pages/teacher/AssignmentResults'))
const ClassChat = lazy(() => import('./pages/teacher/ClassChat'))
const ClassLessonsTeacher = lazy(() => import('./pages/teacher/ClassLessons'))
const ClassLessonsStudent = lazy(() => import('./pages/student/ClassLessons'))
const StudentClassDetail = lazy(() => import('./pages/student/ClassDetail'))
const UserProfile = lazy(() => import('./pages/UserProfile'))
const PublicProfile = lazy(() => import('./pages/PublicProfile'))
const AssignmentList = lazy(() => import('./pages/student/AssignmentList'))
const AssignmentDetail = lazy(() => import('./pages/student/AssignmentDetail'))
const TakeQuiz = lazy(() => import('./pages/student/TakeQuiz'))
const QuizReviewPage = lazy(() => import('./pages/student/QuizReviewPage'))
const StudentDashboard = lazy(() => import('./pages/student/Dashboard'))
const StudentClasses = lazy(() => import('./pages/student/Classes'))
const MyAttendance = lazy(() => import('./pages/student/MyAttendance'))
const ParentLayout = lazy(() => import('./pages/parent/ParentLayout'))
const ParentDashboard = lazy(() => import('./pages/parent/Dashboard'))
const LinkChild = lazy(() => import('./pages/parent/LinkChild'))
const ChildAssignments = lazy(() => import('./pages/parent/ChildAssignments'))
const ChildAttendance = lazy(() => import('./pages/parent/ChildAttendance'))

/** Chuyển người dùng về trang chủ đúng vai trò. */
function HomeRedirect() {
  const { session, role, loading } = useAuth()
  if (loading) return <FullPageSpinner />
  if (!session) return <Navigate to="/login" replace />
  if (!role) return <MissingRole />
  return <Navigate to={`/${role}`} replace />
}

/** Chỉ cho khách (chưa đăng nhập) vào trang đăng nhập/đăng ký. */
function GuestOnly({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()
  if (loading) return <FullPageSpinner />
  if (session) return <Navigate to="/" replace />
  return children
}

/**
 * Bảo vệ route theo vai trò. Đây chỉ là lớp giao diện —
 * quyền truy cập dữ liệu thật sự do RLS của Supabase quyết định.
 */
function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { session, role: currentRole, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullPageSpinner />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (!currentRole) return <MissingRole />
  if (currentRole !== role) return <Navigate to={`/${currentRole}`} replace />
  return children
}

function MissingRole() {
  const { signOut } = useAuth()
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-lg font-semibold">Tài khoản chưa được thiết lập vai trò</h1>
      <p className="max-w-sm text-sm text-muted-warm">
        Không xác định được bạn là giáo viên, học sinh hay phụ huynh. Vui lòng liên hệ giáo viên hoặc
        thử đăng nhập lại.
      </p>
      <Button variant="secondary" onClick={() => signOut()}>
        Đăng xuất
      </Button>
    </div>
  )
}

export function AppRoutes() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <RoutesInner />
    </Suspense>
  )
}

function RoutesInner() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route
        path="/login"
        element={
          <GuestOnly>
            <Login />
          </GuestOnly>
        }
      />
      <Route
        path="/register"
        element={
          <GuestOnly>
            <Register />
          </GuestOnly>
        }
      />

      <Route
        path="/teacher"
        element={
          <RequireRole role="teacher">
            <AppLayout role="teacher" />
          </RequireRole>
        }
      >
        <Route index element={<TeacherDashboard />} />
        <Route path="classes" element={<TeacherClasses />} />
        <Route path="classes/:classId" element={<ClassLayout />}>
          <Route index element={<ClassStudents />} />
          <Route path="attendance" element={<ClassAttendance />} />
          <Route path="attendance/:sessionId" element={<TakeAttendance />} />
          <Route path="assignments" element={<ClassAssignments />} />
          <Route path="assignments/new" element={<AssignmentEditor />} />
          <Route path="assignments/:assignmentId" element={<AssignmentResults />} />
          <Route path="assignments/:assignmentId/edit" element={<AssignmentEditor />} />
          <Route path="lessons" element={<ClassLessonsTeacher />} />
          <Route path="chat" element={<ClassChat />} />
        </Route>
        <Route path="profile" element={<UserProfile />} />
        <Route path="profile/:userId" element={<PublicProfile />} />
      </Route>

      <Route
        path="/student"
        element={
          <RequireRole role="student">
            <AppLayout role="student" />
          </RequireRole>
        }
      >
        <Route index element={<StudentDashboard />} />
        <Route path="classes" element={<StudentClasses />} />
        <Route path="classes/:classId" element={<StudentClassDetail />} />
        <Route path="classes/:classId/lessons" element={<ClassLessonsStudent />} />
        <Route path="profile" element={<UserProfile />} />
        <Route path="attendance" element={<MyAttendance />} />
        <Route path="assignments" element={<AssignmentList />} />
        <Route path="assignments/:assignmentId" element={<AssignmentDetail />} />
        <Route path="assignments/:assignmentId/quiz/:submissionId" element={<TakeQuiz />} />
        <Route path="assignments/:assignmentId/review/:submissionId" element={<QuizReviewPage />} />
        <Route path="profile/:userId" element={<PublicProfile />} />
      </Route>

      <Route
        path="/parent"
        element={
          <RequireRole role="parent">
            <AppLayout role="parent" />
          </RequireRole>
        }
      >
        <Route element={<ParentLayout />}>
          <Route index element={<ParentDashboard />} />
          <Route path="link" element={<LinkChild />} />
          <Route path="assignments" element={<ChildAssignments />} />
          <Route path="attendance" element={<ChildAttendance />} />
        </Route>
        <Route path="profile" element={<UserProfile />} />
        <Route path="profile/:userId" element={<PublicProfile />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
