import { useEffect } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './context/AuthContext.jsx'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import CustomerMarketplace from './pages/CustomerMarketplace'
import DriverDashboard from './pages/DriverDashboard'
import MyBookings from './pages/MyBookings'
import Profile from './pages/Profile'
import Auth from './pages/Auth'
import AdminPanel from './pages/AdminPanel'
import NotFound from './pages/NotFound'

function AuthChecking() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-widest">Checking session…</p>
    </div>
  )
}

/**
 * Route guards — the frontend layer only. Every protected API mirrors these
 * checks server-side (require_customer / require_driver / require_admin +
 * account-status enforcement in dependencies/auth.py).
 */
function RequireAuth({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <AuthChecking />
  if (!user) {
    return <Navigate to={`/auth?next=${encodeURIComponent(location.pathname)}`} replace />
  }
  return children
}

function RequireRole({ role, children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <AuthChecking />
  if (!user) {
    return <Navigate to={`/auth?next=${encodeURIComponent(location.pathname)}`} replace />
  }
  if (user.role !== role) {
    // Backend mirrors this: role-scoped endpoints 403 for the wrong role.
    const home = user.role === 'DRIVER' ? '/driver' : user.role === 'ADMIN' ? '/admin' : '/'
    return <Navigate to={location.pathname.startsWith('/admin') ? home : home} replace />
  }
  return children
}

const RequireAdmin = ({ children }) => <RequireRole role="ADMIN">{children}</RequireRole>

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

function Shell({ children }) {
  const { pathname } = useLocation()
  // Driver cockpit and admin panel render their own chrome (the customer
  // web shell — fixed navbar + footer — stays off them).
  const ownChrome = pathname.startsWith('/driver') || pathname.startsWith('/admin')
  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {!ownChrome && <Navbar />}
      <main className={ownChrome ? 'flex-1 w-full' : 'flex-1 w-full pt-20'}>{children}</main>
      {!ownChrome && <Footer />}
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
            path="/profile"
            element={
              <RequireAuth>
                <Profile />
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
          <Route
            path="/admin"
            element={
              <RequireAdmin>
                <AdminPanel />
              </RequireAdmin>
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
