import { useEffect } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './context/AuthContext.jsx'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import CustomerMarketplace from './pages/CustomerMarketplace'
import DriverDashboard from './pages/DriverDashboard'
import MyBookings from './pages/MyBookings'
import Auth from './pages/Auth'
import NotFound from './pages/NotFound'

/**
 * Real JWT auth gates the app:
 *   RequireAuth  → must be signed in (redirects to /auth, preserving the target)
 *   RequireRole  → must have the given role (drivers get /driver, shippers get /)
 */
function RequireAuth({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest">Checking session…</p>
      </div>
    )
  }
  if (!user) {
    return <Navigate to={`/auth?next=${encodeURIComponent(location.pathname)}`} replace />
  }
  return children
}

function RequireRole({ role, children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest">Checking session…</p>
      </div>
    )
  }
  if (!user) {
    return <Navigate to={`/auth?next=${encodeURIComponent(location.pathname)}`} replace />
  }
  if (user.role !== role) {
    return <Navigate to={user.role === 'DRIVER' ? '/driver' : '/'} replace />
  }
  return children
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

function Shell({ children }) {
  const { pathname } = useLocation()
  // The driver cockpit renders its own chrome (header + bottom nav on mobile,
  // full-width dashboard grid on desktop) — the customer web shell stays off it.
  const isDriverCockpit = pathname.startsWith('/driver')
  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {!isDriverCockpit && <Navbar />}
      <main className={isDriverCockpit ? 'flex-1 w-full' : 'flex-1 w-full pt-20'}>{children}</main>
      {!isDriverCockpit && <Footer />}
    </div>
  )
}

function AppRoutes() {
  return (
    <>
      <ScrollToTop />
      <Shell>
        {/* Decorative ambient glows (clipped by design; excluded from overflow guard) */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden" data-overflow-ignore aria-hidden="true">
          <div className="absolute -top-32 -left-32 w-96 h-96 bg-primary/5 rounded-full blur-3xl" />
          <div className="absolute top-1/3 -right-40 w-[28rem] h-[28rem] bg-secondary/5 rounded-full blur-3xl" />
        </div>

        <Routes>
          <Route path="/" element={<CustomerMarketplace />} />
          <Route path="/auth" element={<Auth />} />
          <Route
            path="/bookings"
            element={
              <RequireAuth>
                <MyBookings />
              </RequireAuth>
            }
          />
          <Route
            path="/driver"
            element={
              <RequireRole role="DRIVER">
                <DriverDashboard />
              </RequireRole>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Shell>
    </>
  )
}

export default function App() {
  return <AppRoutes />
}
