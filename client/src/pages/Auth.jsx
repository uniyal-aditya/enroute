import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

const TRUCK_TYPES = [
  'Tata 407 (Medium)',
  'Eicher Pro (Closed Container)',
  'Mahindra Bolero Maxi',
  'Tata Ace (Mini)',
  'Ashok Leyland (Heavy)',
  'Other',
]

const inputCls =
  'w-full h-11 px-3 rounded-lg bg-white border border-slate-300 text-[13px] text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 focus:outline-none'
const labelCls = 'font-label-sm text-[11px] uppercase text-slate-500 font-bold block mb-1'

/** Loads the Google Identity Services script once and resolves on readiness. */
function loadGoogleScript(src = 'https://accounts.google.com/gsi/client') {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve()
    const existing = document.querySelector(`script[src="${src}"]`)
    if (existing) {
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', reject)
      return
    }
    const s = document.createElement('script')
    s.src = src
    s.async = true
    s.defer = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('Failed to load Google Identity Services'))
    document.head.appendChild(s)
  })
}

export default function Auth() {
  const { user, loading, login, register, googleLogin, googleEnabled, isDriver } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    role: 'CUSTOMER',
    truckType: '',
    truckCapacity: '',
  })

  // Google button container + redirect result handling
  const googleBtnRef = useRef(null)
  const googleHandled = useRef(false)

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  // Already signed in? Leave the page.
  useEffect(() => {
    if (!loading && user) {
      navigate(isDriver ? '/driver' : '/', { replace: true })
    }
  }, [loading, user, isDriver, navigate])

  // Respect ?mode=register links
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    if (q.get('mode') === 'register') setMode('register')
  }, [location.search])

  const targetFrom = () => {
    const q = new URLSearchParams(location.search)
    const to = q.get('next')
    if (to && to.startsWith('/') && !to.startsWith('//')) return to
    return isDriver ? '/driver' : '/'
  }

  const afterAuth = () => navigate(targetFrom(), { replace: true })

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      if (mode === 'login') {
        await login(form.email, form.password)
      } else {
        await register({
          name: form.name,
          email: form.email,
          password: form.password,
          phone: form.phone,
          role: form.role,
          truck_type: form.role === 'DRIVER' ? form.truckType : undefined,
          truck_capacity: form.role === 'DRIVER' ? form.truckCapacity : undefined,
        })
      }
      afterAuth()
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  // ---- Google Sign-In (One Tap style button via GIS) -----------------------
  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
    if (!googleEnabled || !clientId) return
    let cancelled = false
    loadGoogleScript()
      .then(() => {
        if (cancelled || !googleBtnRef.current || !window.google?.accounts?.id) return
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: async (response) => {
            if (googleHandled.current) return
            googleHandled.current = true
            setError('')
            setSubmitting(true)
            try {
              await googleLogin(response.credential, {
                role: form.role,
                phone: form.phone,
                truckType: form.truckType,
                truckCapacity: form.truckCapacity,
              })
              googleHandled.current = false
              afterAuth()
            } catch (err) {
              googleHandled.current = false
              setError(err.message)
            } finally {
              setSubmitting(false)
            }
          },
        })
        window.google.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'outline',
          size: 'large',
          width: 320,
          text: 'continue_with',
          shape: 'pill',
        })
      })
      .catch(() => setError('Could not load Google Sign-In. Check your connection.'))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleEnabled])

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex flex-col gap-4">
        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center shadow-sm shrink-0">
            <span className="material-symbols-outlined text-white text-[22px]">local_shipping</span>
          </div>
          <div>
            <h1 className="font-headline-md text-[22px] uppercase font-bold text-slate-900 tracking-tight leading-none">
              {mode === 'login' ? 'Welcome Back' : 'Create Account'}
            </h1>
            <p className="font-label-sm text-[10.5px] text-slate-500 uppercase tracking-widest mt-0.5">
              Enroute — Shared Freight &amp; City Capacity Exchange
            </p>
          </div>
        </div>

        {/* Google button (when the backend has GOOGLE_CLIENT_ID configured) */}
        {googleEnabled && (
          <>
            <div className="flex justify-center pt-1">
              <div ref={googleBtnRef} />
            </div>
            <div className="flex items-center gap-3 text-[11px] uppercase font-bold text-slate-400">
              <span className="h-px flex-1 bg-slate-200" />
              or use email
              <span className="h-px flex-1 bg-slate-200" />
            </div>
          </>
        )}

        {/* Mode tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
          {['login', 'register'].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m)
                setError('')
              }}
              className={`h-9 rounded-lg text-[12px] uppercase font-bold tracking-wide transition-colors ${
                mode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {m === 'login' ? 'Sign In' : 'Sign Up'}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12.5px] text-rose-800" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={submit} className="flex flex-col gap-3" id="auth-form">
          {mode === 'register' && (
            <div>
              <label className={labelCls} htmlFor="auth-name">Full Name</label>
              <input id="auth-name" className={inputCls} value={form.name} onChange={set('name')} placeholder="e.g. Rajesh Sharma" required minLength={2} />
            </div>
          )}

          <div>
            <label className={labelCls} htmlFor="auth-email">Email</label>
            <input id="auth-email" type="email" className={inputCls} value={form.email} onChange={set('email')} placeholder="you@company.com" required autoComplete="email" />
          </div>

          <div>
            <label className={labelCls} htmlFor="auth-password">Password</label>
            <input id="auth-password" type="password" className={inputCls} value={form.password} onChange={set('password')} placeholder={mode === 'register' ? 'At least 6 characters' : 'Your password'} required minLength={mode === 'register' ? 6 : 1} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} />
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label className={labelCls} htmlFor="auth-phone">Phone</label>
                <input id="auth-phone" type="tel" className={inputCls} value={form.phone} onChange={set('phone')} placeholder="98765 43210" required minLength={6} maxLength={20} autoComplete="tel" />
              </div>

              <div>
                <span className={labelCls}>I am a…</span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'CUSTOMER', icon: 'inventory_2', label: 'Shipper' },
                    { id: 'DRIVER', icon: 'local_shipping', label: 'Driver' },
                  ].map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, role: r.id }))}
                      className={`flex items-center justify-center gap-1.5 h-10 rounded-lg border text-[12px] uppercase font-bold transition-colors ${
                        form.role === r.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[17px]">{r.icon}</span>
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              {form.role === 'DRIVER' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={labelCls} htmlFor="auth-truck">Truck Type</label>
                    <select id="auth-truck" className={inputCls} value={form.truckType} onChange={set('truckType')}>
                      <option value="">Select…</option>
                      {TRUCK_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="auth-capacity">Capacity</label>
                    <input id="auth-capacity" className={inputCls} value={form.truckCapacity} onChange={set('truckCapacity')} placeholder="e.g. 2.5 Tons" />
                  </div>
                </div>
              )}
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-headline-sm text-[15px] uppercase tracking-wider font-bold shadow-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Working…
              </>
            ) : mode === 'login' ? (
              'Sign In'
            ) : (
              'Create Account'
            )}
          </button>
        </form>

        <p className="text-center text-[11.5px] text-slate-500">
          {mode === 'login' ? (
            <>
              New to Enroute?{' '}
              <button type="button" className="font-bold text-blue-600 hover:underline" onClick={() => setMode('register')}>
                Create an account
              </button>
            </>
          ) : (
            <>
              Already registered?{' '}
              <button type="button" className="font-bold text-blue-600 hover:underline" onClick={() => setMode('login')}>
                Sign in
              </button>
            </>
          )}
        </p>

        {/* Demo credentials hint (seeded accounts) */}
        <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-[11.5px] text-slate-600 leading-relaxed">
          <span className="font-bold uppercase text-[10px] text-slate-500 block mb-0.5">Demo accounts</span>
          Shipper: <code className="font-mono">customer@enroute.com / Customer123!</code>
          <br />
          Driver: <code className="font-mono">driver@enroute.com / Driver123!</code>
        </div>
      </div>
    </div>
  )
}
