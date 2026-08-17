import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { OnboardingProvider } from './state/OnboardingContext.jsx'
import { AuthProvider, useAuth } from './state/AuthContext.jsx'
import Toast, { useToast } from './components/ui/Toast.jsx'

// Eager: the returning farmer's whole path. They open the app, land on login, and go straight to
// one plot's dashboard — those two screens must not cost a network round trip to appear, so they
// stay in the main chunk. SelectPlot joins them because it sits on that same path for anyone with
// more than one plot, and it is small enough that splitting it would buy a round trip and nothing
// else.
import Login from './screens/Login.jsx'
import SelectPlot from './screens/SelectPlot.jsx'
import ScreenS6 from './screens/ScreenS6.jsx'

// Lazy: everything a farmer either walks through once per plot or never opens at all. The
// registration wizard is a one-time sequence — each step's chunk arrives while they are still
// reading the step before it — and AdminDashboard is a route farmers cannot reach, so its code has
// no business in their download.
const ScreenS1 = lazy(() => import('./screens/ScreenS1.jsx'))
const ScreenBaseline = lazy(() => import('./screens/ScreenBaseline.jsx'))
const ScreenS2 = lazy(() => import('./screens/ScreenS2.jsx'))
const ScreenS3 = lazy(() => import('./screens/ScreenS3.jsx'))
const ScreenS4 = lazy(() => import('./screens/ScreenS4.jsx'))
const ScreenS5 = lazy(() => import('./screens/ScreenS5.jsx'))
const ScreenS7 = lazy(() => import('./screens/ScreenS7.jsx'))
const ScreenS8 = lazy(() => import('./screens/ScreenS8.jsx'))
const AdminDashboard = lazy(() => import('./screens/AdminDashboard.jsx'))

// One waiting state for both kinds of wait. A route that is still fetching its chunk and a route
// still checking the session look identical to the person holding the phone, so they should look
// identical on screen — a second, differently-worded spinner would only make one wait feel like
// two.
function RouteLoading({ message = 'กำลังโหลด...' }) {
  return <div className="flex items-center justify-center h-full text-on-surf-var text-sm">{message}</div>
}

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <RouteLoading message="กำลังตรวจสอบเซสชัน..." />
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  if (user.role === 'admin' && location.pathname !== '/admin') return <Navigate to="/admin" replace />
  return children
}

function AdminRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <RouteLoading message="กำลังตรวจสอบเซสชัน..." />
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'admin') return <Navigate to="/" replace />
  return children
}

function RootRedirect() {
  const { user, loading, plots } = useAuth()
  if (loading) return <RouteLoading message="กำลังตรวจสอบเซสชัน..." />
  if (!user) return <Navigate to="/login" replace />
  if (user.role === 'admin') return <Navigate to="/admin" replace />
  if (plots.length === 1) return <Navigate to={`/dashboard/${plots[0].id}`} replace />
  if (plots.length > 1) return <Navigate to="/select-plot" replace />
  return <Navigate to="/register/step-1" replace />
}

function AppInner() {
  const { toast, showToast, hideToast } = useToast()
  const location = useLocation()
  const isAdminPath = location.pathname.startsWith('/admin')
  const isAppPath = location.pathname === '/select-plot'
    || location.pathname.startsWith('/dashboard/')
    || location.pathname === '/milestones'
    || location.pathname === '/my-plots'
  const isWizardPath = location.pathname === '/login' || location.pathname.startsWith('/register/')
  const usesPlainWrapper = isAdminPath || isAppPath || isWizardPath

  const routes = (
    <Suspense fallback={<RouteLoading />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<RootRedirect />} />
        <Route path="/register/step-1" element={<ProtectedRoute><ScreenS1 showToast={showToast} /></ProtectedRoute>} />
        <Route path="/register/baseline" element={<ProtectedRoute><ScreenBaseline showToast={showToast} /></ProtectedRoute>} />
        <Route path="/register/step-2" element={<ProtectedRoute><ScreenS2 showToast={showToast} /></ProtectedRoute>} />
        <Route path="/register/step-3" element={<ProtectedRoute><ScreenS3 showToast={showToast} /></ProtectedRoute>} />
        <Route path="/register/step-4" element={<ProtectedRoute><ScreenS4 showToast={showToast} /></ProtectedRoute>} />
        <Route path="/register/step-5" element={<ProtectedRoute><ScreenS5 showToast={showToast} /></ProtectedRoute>} />
        <Route path="/select-plot" element={<ProtectedRoute><SelectPlot /></ProtectedRoute>} />
        <Route path="/dashboard/:plotId" element={<ProtectedRoute><ScreenS6 showToast={showToast} /></ProtectedRoute>} />
        <Route path="/milestones" element={<ProtectedRoute><ScreenS7 showToast={showToast} /></ProtectedRoute>} />
        <Route path="/my-plots" element={<ProtectedRoute><ScreenS8 showToast={showToast} /></ProtectedRoute>} />
        <Route path="/admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )

  // Every named route now provides its own desktop layout: admin and the farmer app
  // (dashboard/milestones/my-plots/select-plot) use AppShell's sidebar, and the onboarding
  // wizard (login/register/*) uses WizardShell's split-screen — so all of them render full-width
  // instead of inside the phone-mockup frame. The `.phone-shell` else branch below is now only
  // ever reached by the momentary `/` root-redirect render and any unmatched path.
  // `md:min-h-screen` (not unconditional): the farmer app's AppShell and the onboarding
  // wizard's WizardShell each already force their own >=100dvh height at every width, so this
  // outer wrapper's min-height is redundant for them. AdminDashboard is the exception — its
  // AppShell content-wrapper intentionally sizes to actual content at mobile (see AppShell.jsx)
  // so short admin tabs don't scroll past their content; forcing min-height here unconditionally
  // would silently reintroduce that same dead-scroll-space bug one level up.
  if (usesPlainWrapper) {
    return (
      <div className="relative md:min-h-screen bg-surface">
        {routes}
        <Toast message={toast.message} show={toast.show} onDone={hideToast} />
      </div>
    )
  }

  return (
    <div className="flex justify-center min-h-screen bg-surf-low">
      <div className="phone-shell">
        {routes}
        <Toast message={toast.message} show={toast.show} onDone={hideToast} />
      </div>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <OnboardingProvider>
        <AppInner />
      </OnboardingProvider>
    </AuthProvider>
  )
}
