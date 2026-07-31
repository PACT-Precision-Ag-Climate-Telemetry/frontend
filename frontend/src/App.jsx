import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { OnboardingProvider } from './state/OnboardingContext.jsx'
import { AuthProvider, useAuth } from './state/AuthContext.jsx'
import Toast, { useToast } from './components/ui/Toast.jsx'
import Login from './screens/Login.jsx'
import SelectPlot from './screens/SelectPlot.jsx'
import ScreenS1 from './screens/ScreenS1.jsx'
import ScreenBaseline from './screens/ScreenBaseline.jsx'
import ScreenS2 from './screens/ScreenS2.jsx'
import ScreenS3 from './screens/ScreenS3.jsx'
import ScreenS4 from './screens/ScreenS4.jsx'
import ScreenS5 from './screens/ScreenS5.jsx'
import ScreenS6 from './screens/ScreenS6.jsx'
import ScreenS7 from './screens/ScreenS7.jsx'
import ScreenS8 from './screens/ScreenS8.jsx'
import AdminDashboard from './screens/AdminDashboard.jsx'

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <div className="flex items-center justify-center h-full text-on-surf-var text-sm">กำลังตรวจสอบเซสชัน...</div>
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  if (user.role === 'admin' && location.pathname !== '/admin') return <Navigate to="/admin" replace />
  return children
}

function AdminRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="flex items-center justify-center h-full text-on-surf-var text-sm">กำลังตรวจสอบเซสชัน...</div>
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'admin') return <Navigate to="/" replace />
  return children
}

function RootRedirect() {
  const { user, loading, plots } = useAuth()
  if (loading) return <div className="flex items-center justify-center h-full text-on-surf-var text-sm">กำลังตรวจสอบเซสชัน...</div>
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
