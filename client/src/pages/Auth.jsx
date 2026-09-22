import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

/**
 * Auth — simple, responsive sign-in surface (NOT a dashboard).
 * Three methods: Email + Password · Mobile + OTP · Google.
 * After auth, accounts without completed role setup see
 * "How will you use Enroute?" (DRIVER / CUSTOMER only — admins are
 * provisioned by the system, never selectable here).
 */

const TABS = [
  { id: 'email', label: 'Email', icon: 'mail' },
  { id: 'otp', label: 'Phone OTP', icon: 'smartphone' },
]

function GoogleButton({ onSuccess }) {
  const containerRef = useRef(null)
  const { googleEnabled } = useAuth()
  const [rendered, setRendered] = useState(false)

  useEffect(() => {
    if (!googleEnabled || rendered || !containerRef.current) return
    if (!window.google?.accounts?.id) return
    try {
      window.google.accounts.id.initialize({
        client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
        callback: (response) => onSuccess(response.credential),
      })
      window.google.accounts.id.renderButton(containerRef.current, {
        theme: 'outline',
        size: 'large',
        width: 320,
        text: 'continue_with',
      })
      setRendered(true)
    } catch {
      /* GSI not ready */
    }
  }, [googleEnabled, rendered, onSuccess])

  if (!googleEnabled) return null
  return <div ref={containerRef} className="flex justify-center py-1" />
}

function AuthShell({ title, subtitle, children }) {
  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm bg-surface-container-lowest rounded-xl border border-outline-variant/40 shadow-sm p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-on-primary text-[22px]">local_shipping</span>
          </div>
          <div>
            <h1 className="font-headline-md text-[19px] uppercase font-bold text-on-surface leading-none">{title}</h1>
            <p className="font-body-sm text-[11.5px] text-on-surface-variant mt-1">{subtitle}</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}

const inputCls =
  'w-full h-11 px-3 rounded-lg bg-surface-container-low border border-outline-variant/40 font-body-md text-[13px] text-on-surface focus:outline-none focus:border-primary transition-all'
const labelCls = 'font-label-sm text-[10.5px] uppercase text-on-surface-variant font-bold block mb-1'

function RoleSetup() {
  const { user, completeRoleSetup, logout } = useAuth()
  const [role, setRole] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const choose = async (r) => {
    setRole(r)
    setBusy(true)
    setError('')
    try {
      await completeRoleSetup(r)
    } catch (err) {
      setError(err.message)
      setBusy(false)
      return
    }
    setBusy(false)
  }

  return (
    <AuthShell title="How will you use Enroute?" subtitle={`Signed in as ${user?.email || 'new user'}`}>
      <button
        type="button"
        disabled={busy}
        onClick={() => choose('CUSTOMER')}
        className="flex items-center gap-3 p-3.5 rounded-lg border-2 border-outline-variant/40 bg-surface-container-low hover:border-primary hover:bg-primary/5 text-left transition-all cursor-pointer disabled:opacity-50"
      >
        <span className="material-symbols-outlined text-primary text-[26px]">inventory_2</span>
        <span className="flex flex-col">
          <span className="font-headline-sm text-[16px] uppercase font-bold text-on-surface">Customer</span>
          <span className="font-body-sm text-[11.5px] text-on-surface-variant">Find trucks, book capacity, track shipments</span>
        </span>
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => choose('DRIVER')}
        className="flex items-center gap-3 p-3.5 rounded-lg border-2 border-outline-variant/40 bg-surface-container-low hover:border-primary hover:bg-primary/5 text-left transition-all cursor-pointer disabled:opacity-50"
      >
        <span className="material-symbols-outlined text-secondary text-[26px]">local_shipping</span>
        <span className="flex flex-col">
          <span className="font-headline-sm text-[16px] uppercase font-bold text-on-surface">Driver</span>
          <span className="font-body-sm text-[11.5px] text-on-surface-variant">List routes, sell spare capacity, manage trips</span>
        </span>
      </button>
      {error && <p className="font-body-sm text-[12px] text-error px-1">{error}</p>}
      <p className="font-body-sm text-[10.5px] text-on-surface-variant/80 px-1">
        Driver accounts go through a quick Enroute operations review before their listings go public.
      </p>
      <button
        type="button"
        onClick={logout}
        className="font-label-sm text-[10.5px] uppercase font-bold text-on-surface-variant hover:text-on-surface underline underline-offset-2 cursor-pointer px-1 text-left"
      >
        Use a different account
      </button>
    </AuthShell>
  )
}

export default function Auth() {
  const { login, register, requestOtp, verifyOtp, googleLogin } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const nextParam = searchParams.get('next') || ''
  const modeParam = searchParams.get('mode')

  const { user, loading, needsRoleSetup } = useAuth()

  const [tab, setTab] = useState('email')
  const [isRegister, setIsRegister] = useState(modeParam === 'register')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // OTP state
  const [otpStage, setOtpStage] = useState('request') // request | verify
  const [otpPhone, setOtpPhone] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [otpSent, setOtpSent] = useState(false)

  useEffect(() => {
    setIsRegister(modeParam === 'register')
  }, [modeParam])

  const afterAuth = (u) => {
    const target =
      nextParam ||
      (u?.role === 'DRIVER' ? '/driver' : u?.role === 'ADMIN' ? '/admin' : '/')
    navigate(target, { replace: true })
  }

  // Signed-in users without completed role setup must finish it
  if (!loading && user && needsRoleSetup) {
    return <RoleSetup />
  }

  const submitEmail = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const fd = new FormData(e.currentTarget)
      if (isRegister) {
        const payload = {
          name: String(fd.get('name') || '').trim(),
          email: String(fd.get('email') || '').trim(),
          password: String(fd.get('password') || ''),
          phone: String(fd.get('phone') || '').trim(),
        }
        const u = await register(payload)
        afterAuth(u)
      } else {
        const u = await login(String(fd.get('email') || ''), String(fd.get('password') || ''))
        afterAuth(u)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const submitOtpRequest = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await requestOtp(otpPhone)
      setOtpSent(true)
      setOtpStage('verify')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const submitOtpVerify = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const u = await verifyOtp(otpPhone, otpCode)
      afterAuth(u)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title={isRegister ? 'Create Account' : 'Welcome Back'}
      subtitle="Sign in to book and manage freight capacity"
    >
      {/* Method tabs */}
      <div className="flex bg-surface-container rounded-lg p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id)
              setError('')
            }}
            className={`flex-1 h-9 rounded-md font-label-md text-[11px] uppercase font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              tab === t.id ? 'bg-surface-container-lowest text-on-surface shadow-sm' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <p className="font-body-sm text-[12px] text-error bg-error/5 border border-error/20 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {tab === 'email' && (
        <form onSubmit={submitEmail} className="flex flex-col gap-3">
          {isRegister && (
            <>
              <div>
                <label className={labelCls} htmlFor="auth-name">Full Name</label>
                <input id="auth-name" name="name" required maxLength={100} className={inputCls} placeholder="Your name" autoComplete="name" />
              </div>
              <div>
                <label className={labelCls} htmlFor="auth-phone">Mobile Number</label>
                <input id="auth-phone" name="phone" required className={inputCls} placeholder="98765 43210" autoComplete="tel" />
              </div>
            </>
          )}
          <div>
            <label className={labelCls} htmlFor="auth-email">Email</label>
            <input id="auth-email" name="email" type="email" required className={inputCls} placeholder="you@company.com" autoComplete="email" />
          </div>
          <div>
            <label className={labelCls} htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              name="password"
              type="password"
              required
              minLength={isRegister ? 8 : 1}
              className={inputCls}
              placeholder={isRegister ? 'At least 8 characters' : 'Your password'}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full h-11 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-headline-sm text-[15px] uppercase tracking-wider font-bold flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Please wait…' : isRegister ? 'Create Account' : 'Sign In'}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsRegister((v) => !v)
              setError('')
            }}
            className="font-body-sm text-[12px] text-on-surface-variant hover:text-on-surface underline underline-offset-2 cursor-pointer"
          >
            {isRegister ? 'Already have an account? Sign in' : 'New to Enroute? Create an account'}
          </button>
        </form>
      )}

      {tab === 'otp' && (
        otpStage === 'request' ? (
          <form onSubmit={submitOtpRequest} className="flex flex-col gap-3">
            <div>
              <label className={labelCls} htmlFor="otp-phone">Mobile Number</label>
              <div className="flex items-center gap-2">
                <span className="font-label-md text-[13px] font-bold text-on-surface-variant shrink-0">+91</span>
                <input
                  id="otp-phone"
                  value={otpPhone}
                  onChange={(e) => setOtpPhone(e.target.value)}
                  inputMode="numeric"
                  pattern="[0-9]{10}"
                  maxLength={10}
                  required
                  className={inputCls}
                  placeholder="10-digit mobile number"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy || otpPhone.replace(/\D/g, '').length !== 10}
              className="w-full h-11 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-headline-sm text-[15px] uppercase tracking-wider font-bold flex items-center justify-center shadow-sm transition-all cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Sending…' : 'Send Verification Code'}
            </button>
            <p className="font-body-sm text-[10.5px] text-on-surface-variant/80 px-0.5">
              We'll text you a one-time code. Standard rates may apply.
            </p>
          </form>
        ) : (
          <form onSubmit={submitOtpVerify} className="flex flex-col gap-3">
            <p className="font-body-md text-[13px] text-on-surface">
              Code sent to <strong>+91 {otpPhone}</strong>
            </p>
            <div>
              <label className={labelCls} htmlFor="otp-code">6-Digit Code</label>
              <input
                id="otp-code"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                className={inputCls + ' tracking-[0.4em] font-bold text-center'}
                placeholder="••••••"
              />
            </div>
            <button
              type="submit"
              disabled={busy || otpCode.length !== 6}
              className="w-full h-11 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-headline-sm text-[15px] uppercase tracking-wider font-bold flex items-center justify-center shadow-sm transition-all cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Verifying…' : 'Verify & Sign In'}
            </button>
            <div className="flex items-center justify-between font-body-sm text-[12px]">
              <button type="button" onClick={() => setOtpStage('request')} className="text-on-surface-variant hover:text-on-surface underline underline-offset-2 cursor-pointer">
                Change number
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setError('')
                  try {
                    await requestOtp(otpPhone)
                    setOtpSent(true)
                  } catch (err) {
                    setError(err.message)
                  }
                }}
                className="text-secondary hover:underline cursor-pointer font-semibold"
              >
                Resend code
              </button>
            </div>
          </form>
        )
      )}

      {/* Google */}
      <GoogleButton onSuccess={async (credential) => {
        setBusy(true)
        setError('')
        try {
          const u = await googleLogin(credential)
          afterAuth(u)
        } catch (err) {
          setError(err.message)
        } finally {
          setBusy(false)
        }
      }} />

      <p className="font-body-sm text-[10px] text-on-surface-variant/70 leading-relaxed px-0.5">
        By continuing you agree to Enroute's terms of use and fair-loading policy.
        Accounts violating platform trust rules may be suspended by operations.
      </p>
    </AuthShell>
  )
}
