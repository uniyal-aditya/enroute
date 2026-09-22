import { useState, useEffect, useCallback } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import api from '../api/client'

const NAV_PILL_BASE = 'px-4 py-1.5 rounded-lg font-label-md text-[12px] uppercase transition-colors '

/**
 * Customer header — real authenticated session. Sign-in state drives the
 * right-hand cluster: signed-out visitors get Sign in / Get started;
 * signed-in users get their identity chip with a sign-out action.
 */
export default function Navbar() {
  const { user, isAuthenticated, isDriver, isAdmin, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [unread, setUnread] = useState(0)

  // Global unread badge — same feed as My Bookings' activity panel. Refreshes
  // on navigation and on the shared 'enroute-notif-refresh' event so actions
  // like "Mark all read" clear the navbar instantly, without a reload.
  const refreshUnread = useCallback(() => {
    if (!isAuthenticated) {
      setUnread(0)
      return
    }
    api
      .get('/notifications/mine')
      .then((res) => setUnread(res.data?.unread_count || 0))
      .catch(() => {
        /* non-fatal — badge just stays as-is */
      })
  }, [isAuthenticated])

  useEffect(() => {
    refreshUnread()
  }, [refreshUnread, location.pathname])

  useEffect(() => {
    if (!isAuthenticated) return
    window.addEventListener('enroute-notif-refresh', refreshUnread)
    return () => window.removeEventListener('enroute-notif-refresh', refreshUnread)
  }, [isAuthenticated, refreshUnread])

  const onMarketplace = location.pathname === '/'
  const onBookings = location.pathname === '/bookings'
  const onProfile = location.pathname === '/profile'

  const initials = (user?.name || 'ER')
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()

  const pillClass = (active) =>
    NAV_PILL_BASE +
    (active
      ? 'text-on-surface font-semibold bg-surface-container-lowest shadow-sm'
      : 'text-on-surface-variant hover:text-on-surface')

  const go = (to) => (e) => {
    e.preventDefault()
    setMenuOpen(false)
    navigate(to)
  }

  const handleSignOut = () => {
    setMenuOpen(false)
    logout()
    navigate('/')
  }

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-surface/95 backdrop-blur-xl border-b border-outline-variant/30 shadow-[0_1px_8px_rgba(0,0,0,0.03)]">
      <div className="h-16 w-full px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-4 min-w-0">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center shadow-sm">
              <span className="material-symbols-outlined text-on-primary text-[22px]">local_shipping</span>
            </div>
            <div className="flex flex-col text-left">
              <div className="flex items-center gap-2">
                <span className="font-headline-md text-[20px] tracking-wider text-on-surface uppercase font-bold">ENROUTE</span>
                <span className="px-1.5 py-0.5 rounded bg-primary-fixed text-on-primary-fixed font-label-sm text-[10px] uppercase font-bold hidden md:inline">SIH-26205</span>
              </div>
              <span className="font-label-sm text-[9.5px] text-on-surface-variant uppercase tracking-widest hidden lg:inline-block">
                Shared Freight &amp; City Capacity Exchange
              </span>
            </div>
          </Link>

          <div className="h-6 w-px bg-outline-variant/40 hidden xl:block" />
          <nav className="hidden xl:flex items-center bg-surface-container-low p-1 rounded-xl" aria-label="Primary">
            <a href="/" onClick={go('/')} className={pillClass(onMarketplace)}>Book Capacity</a>
            <a href="/bookings" onClick={go('/bookings')} className={pillClass(onBookings)}>My Bookings</a>
            {isDriver && (
              <a href="/driver" onClick={go('/driver')} className={pillClass(location.pathname === '/driver')}>Driver Cockpit</a>
            )}
            {isAdmin && (
              <a href="/admin" onClick={go('/admin')} className={pillClass(location.pathname === '/admin')}>Operations</a>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-surface-container-lowest border border-outline-variant/30 shadow-xs">
            <span className="w-2 h-2 rounded-full bg-tertiary animate-pulse" />
            <span className="font-code-telemetry text-[11px] text-on-surface font-medium">ENROUTE LIVE</span>
          </div>

          {isAuthenticated ? (
            <>
              <Link
                to="/bookings#activity"
                data-testid="nav-notif-bell"
                title="Notifications — your activity feed lives on My Bookings"
                aria-label={`Notifications${unread > 0 ? ` (${unread} unread)` : ''}`}
                onClick={() => setMenuOpen(false)}
                className="relative w-9 h-9 rounded-lg border flex items-center justify-center transition-colors bg-surface-container-lowest border-outline-variant/40 text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">notifications</span>
                {unread > 0 && (
                  <span
                    data-testid="nav-notif-badge"
                    className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-error text-white font-label-sm text-[9.5px] uppercase font-bold flex items-center justify-center shadow-sm"
                  >
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </Link>
              <div className="hidden sm:flex items-center gap-2.5 pl-1">
                <div className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center font-bold text-[14px]">
                  {initials}
                </div>
                <div className="hidden md:flex flex-col text-left leading-tight">
                  <span className="font-label-md text-[12px] text-on-surface uppercase font-bold truncate max-w-[140px]">
                    {user?.name || 'Operator'}
                  </span>
                  <span className="font-label-sm text-[10px] text-on-surface-variant uppercase">
                    {isDriver ? 'Driver' : isAdmin ? 'Operations' : 'Shipper'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/profile')}
                title="My profile & trust summary"
                aria-label="My profile"
                className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors ${
                  onProfile
                    ? 'bg-primary-fixed text-on-primary-fixed border-primary-fixed'
                    : 'bg-surface-container-lowest border-outline-variant/40 text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]">account_circle</span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="h-9 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest font-label-md text-[11.5px] uppercase font-bold text-on-surface-variant hover:text-on-surface hover:border-outline-variant transition-colors"
              >
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link
                to="/auth"
                className="h-9 px-3.5 rounded-lg border border-outline-variant/40 bg-surface-container-lowest font-label-md text-[11.5px] uppercase font-bold text-on-surface hover:border-outline-variant transition-colors flex items-center"
              >
                Sign In
              </Link>
              <Link
                to="/auth?mode=register"
                className="h-9 px-3.5 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-label-md text-[11.5px] uppercase font-bold shadow-sm transition-colors flex items-center"
              >
                Get Started
              </Link>
            </>
          )}

          <button
            className="w-9 h-9 rounded-lg bg-surface-container-lowest border border-outline-variant/30 flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors xl:hidden"
            type="button"
            aria-label="Menu"
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span className="material-symbols-outlined text-[20px]">{menuOpen ? 'close' : 'menu'}</span>
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="xl:hidden border-t border-outline-variant/30 bg-surface px-4 py-3 flex flex-col gap-1" data-testid="mobile-nav">
          <a href="/" onClick={go('/')} className={pillClass(onMarketplace) + ' w-full text-left py-2'}>Book Capacity</a>
          <a href="/bookings" onClick={go('/bookings')} className={pillClass(onBookings) + ' w-full text-left py-2'}>My Bookings</a>
          {isAuthenticated && (
            <a href="/profile" onClick={go('/profile')} className={pillClass(onProfile) + ' w-full text-left py-2'}>My Profile</a>
          )}          {isDriver && (
              <a href="/driver" onClick={go('/driver')} className={pillClass(location.pathname === '/driver') + ' w-full text-left py-2'}>Driver Cockpit</a>
            )}
          {isAdmin && (
              <a href="/admin" onClick={go('/admin')} className={pillClass(location.pathname === '/admin') + ' w-full text-left py-2'}>Operations Panel</a>
            )}
          {isAuthenticated && (
            <button type="button" onClick={handleSignOut} className="text-left px-4 py-2 rounded-lg font-label-md text-[12px] uppercase text-rose-700 hover:bg-rose-50 font-bold">
              Sign Out
            </button>
          )}
        </div>
      )}
    </header>
  )
}
