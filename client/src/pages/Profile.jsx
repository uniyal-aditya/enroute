import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/client'
import { useAuth } from '../context/AuthContext.jsx'
import { formatDateTime } from '../utils/format.jsx'

/**
 * Profile — the signed-in account's trust summary, built only from real rows:
 * verification states (phone/OTP, password vs Google, driver ops review),
 * booking/listing activity, and the reports this user filed with their
 * operations outcomes. No fabricated scores or fake verification claims.
 */
export default function Profile() {
  const { user } = useAuth()
  const [summary, setSummary] = useState(null)
  const [outbound, setOutbound] = useState(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    api
      .get('/auth/me/trust-summary')
      .then((res) => setSummary(res.data))
      .catch(() => setError(true))
    api
      .get('/outbound/mine')
      .then((res) => setOutbound(res.data))
      .catch(() => setOutbound({ items: [], email_configured: false }))
  }, [])

  const isDriver = user?.role === 'DRIVER'

  return (
    <div className="px-space-md xl:px-space-lg pb-space-xl space-y-4 max-w-4xl mx-auto">
      {/* Header */}
      <div className="border-b border-outline-variant/40 pb-space-sm">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-tertiary animate-pulse" />
          <span className="font-label-sm text-label-sm uppercase tracking-widest text-on-surface-variant font-bold">
            Account &amp; Trust
          </span>
        </div>
        <h1 className="font-headline-lg text-headline-lg uppercase font-bold text-on-surface tracking-tight mt-1">
          My Profile
        </h1>
        <p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
          Your identity, verification states, and platform activity — everything here comes from real account data.
        </p>
      </div>

      {error && (
        <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/30 p-4">
          <p className="font-body-sm text-[12.5px] text-on-surface-variant">
            Could not load your trust summary. Please refresh and try again.
          </p>
        </div>
      )}

      {!summary && !error && (
        <div className="bg-surface-container-lowest rounded-xl py-16 text-center border border-outline-variant/30">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="font-body-sm text-[12px] text-on-surface-variant mt-3">Loading trust summary…</p>
        </div>
      )}

      {summary && (
        <>
          {/* Identity card */}
          <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm border border-outline-variant/30">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-full bg-primary text-on-primary flex items-center justify-center font-bold text-[20px] shrink-0">
                {(summary.name || 'E').charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-headline-md text-[19px] font-bold text-on-surface uppercase truncate">
                    {summary.name}
                  </span>
                  <StatusChip status={summary.account_status} />
                </div>
                <p className="font-body-sm text-[12px] text-on-surface-variant mt-0.5 truncate">
                  {user?.email} · {summary.role.toLowerCase()} · member since {formatDateTime(summary.member_since)}
                </p>
              </div>
            </div>
          </div>

          {/* Verification states */}
          <section className="space-y-2">
            <h2 className="font-headline-sm text-[15px] uppercase font-bold text-on-surface tracking-tight flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-secondary">verified_user</span>
              Verification States
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <VerifyRow
                label="Phone (OTP login)"
                ok={summary.phone_verified}
                yes="Verified via one-time code"
                no={summary.phone_on_file ? 'Number on file — not yet OTP-verified' : 'No mobile number on file'}
                icon="smartphone"
              />
              <VerifyRow
                label="Authentication method"
                ok={summary.google_linked}
                neutral={summary.password_set}
                yes="Google account linked"
                no="Password + email only"
                neutralText="Email + password"
                icon="lock"
              />
              <VerifyRow
                label="Role setup"
                ok={summary.role_setup_completed}
                yes="Completed"
                no="Not completed"
                icon="how_to_reg"
              />
              {isDriver && (
                <VerifyRow
                  label="Operator review (Enroute operations)"
                  ok={summary.driver_review === 'APPROVED'}
                  pending={summary.driver_review === 'PENDING_REVIEW'}
                  failed={summary.driver_review === 'REJECTED'}
                  yes="Approved operator"
                  no="Not approved"
                  pendingText="Pending review"
                  icon="local_shipping"
                />
              )}
            </div>
            <p className="font-body-sm text-[11px] text-on-surface-variant">
              These are Enroute platform reviews only — not government or VAHAN verifications.
            </p>
          </section>

          {/* Activity */}
          <section className="space-y-2">
            <h2 className="font-headline-sm text-[15px] uppercase font-bold text-on-surface tracking-tight flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-tertiary">insights</span>
              {isDriver ? 'Fleet Activity' : 'Shipping Activity'}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {isDriver ? (
                <>
                  <Metric label="Listings Published" value={summary.listings_total} />
                  <Metric label="Live on Marketplace" value={summary.listings_live} tone="text-secondary" />
                  <Metric label="Trips Completed" value={summary.trips_completed} tone="text-emerald-700" />
                </>
              ) : (
                <>
                  <Metric label="Bookings Placed" value={summary.bookings_total} />
                  <Metric label="Delivered" value={summary.bookings_completed} tone="text-emerald-700" />
                </>
              )}
            </div>
          </section>

          {/* Reports filed + outcomes */}
          <section className="space-y-2">
            <h2 className="font-headline-sm text-[15px] uppercase font-bold text-on-surface tracking-tight flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-on-surface-variant">gavel</span>
              Reports I Filed
            </h2>
            <div className="grid grid-cols-3 gap-2.5">
              <Metric label="Total Filed" value={summary.reports_filed_total} />
              <Metric label="In Review" value={summary.reports_filed_open} tone="text-amber-700" />
              <Metric label="Resolved" value={summary.reports_filed_resolved} tone="text-emerald-700" />
            </div>

            {summary.recent_filed.length === 0 ? (
              <p className="font-body-sm text-[12px] text-on-surface-variant bg-surface-container-lowest rounded-xl border border-outline-variant/30 p-3.5">
                No reports filed. If something goes wrong, report a driver, a booking, or suspicious
                activity from the marketplace — operations reviews every report.
              </p>
            ) : (
              <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/30 divide-y divide-outline-variant/30">
                {summary.recent_filed.map((r) => (
                  <div key={r.id} className="px-3.5 py-2.5 flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-label-md text-[12.5px] font-bold text-on-surface truncate">{r.title}</p>
                      <ReportBadge status={r.status} />
                    </div>
                    <div className="flex items-center gap-2 flex-wrap font-body-sm text-[11px] text-on-surface-variant">
                      <span className="font-code-telemetry">#{r.id}</span>
                      <span>{String(r.category).replace(/_/g, ' ').toLowerCase()}</span>
                      <span>· filed {formatDateTime(r.created_at)}</span>
                    </div>
                    {r.action_taken && (
                      <p className="font-body-sm text-[11.5px] text-on-surface">
                        <span className="font-bold">Outcome:</span> {r.action_taken}
                        {r.admin_note ? ` — ${r.admin_note}` : ''}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
            <Link to="/bookings" className="inline-flex items-center gap-1 font-label-sm text-[11px] uppercase font-bold text-primary hover:underline">
              Full report history &amp; activity feed
              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
            </Link>

            {/* Out-of-app confirmations — honest delivery states only */}
            {outbound && outbound.items.length > 0 && (
              <div className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-3.5 space-y-2">
                <p className="font-label-sm text-[10.5px] uppercase font-bold text-on-surface-variant flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px]">outgoing_mail</span>
                  Confirmations sent outside the app
                </p>
                {outbound.items.slice(0, 3).map((m) => (
                  <div key={m.id} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-body-sm text-[12px] text-on-surface truncate">{m.subject}</p>
                      <p className="font-code-telemetry text-[10.5px] text-on-surface-variant">
                        {m.channel} · {m.to_address} · {formatDateTime(m.created_at)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded font-label-sm text-[9.5px] uppercase font-bold border ${
                        m.status === 'SENT'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : 'bg-amber-100 text-amber-900 border-amber-300'
                      }`}
                    >
                      {m.status === 'SENT' ? 'Sent' : 'Queued'}
                    </span>
                  </div>
                ))}
                {!outbound.email_configured && (
                  <p className="font-body-sm text-[10.5px] text-on-surface-variant">
                    Email delivery is not yet active on this server — messages are recorded here and queued for
                    sending once a provider is configured.
                  </p>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}

function Metric({ label, value, tone = 'text-on-surface' }) {
  return (
    <div className="bg-surface-container-lowest rounded-xl p-3 shadow-sm border border-outline-variant/30 flex flex-col gap-0.5">
      <span className="font-label-sm text-[10.5px] uppercase font-bold text-on-surface-variant">{label}</span>
      <span className={`font-headline-lg text-[26px] font-bold leading-none ${tone}`}>{value}</span>
    </div>
  )
}

function VerifyRow({ label, ok, pending, failed, yes, no, neutral, neutralText, icon }) {
  const state = ok ? 'ok' : pending ? 'pending' : failed ? 'failed' : neutral ? 'neutral' : 'no'
  const TONES = {
    ok: { chip: 'bg-emerald-100 text-emerald-800 border-emerald-300', icon: 'check_circle', text: 'text-emerald-800' },
    pending: { chip: 'bg-amber-100 text-amber-900 border-amber-300', icon: 'hourglass_top', text: 'text-amber-800' },
    failed: { chip: 'bg-rose-100 text-rose-800 border-rose-300', icon: 'cancel', text: 'text-rose-700' },
    neutral: { chip: 'bg-surface-container text-on-surface-variant border-outline-variant/40', icon: 'mail', text: 'text-on-surface' },
    no: { chip: 'bg-surface-container text-on-surface-variant border-outline-variant/40', icon: 'radio_button_unchecked', text: 'text-on-surface-variant' },
  }
  const t = TONES[state]
  const text = state === 'ok' ? yes : state === 'pending' ? pendingText : state === 'failed' ? no : state === 'neutral' ? neutralText : no
  return (
    <div className="bg-surface-container-lowest rounded-xl p-3 shadow-sm border border-outline-variant/30 flex items-center gap-2.5">
      <span className="material-symbols-outlined text-[20px] text-on-surface-variant shrink-0">{icon}</span>
      <div className="flex-1 min-w-0">
        <p className="font-label-sm text-[10.5px] uppercase font-bold text-on-surface-variant">{label}</p>
        <p className={`font-body-sm text-[12px] font-medium ${t.text}`}>{text}</p>
      </div>
      <span className={`material-symbols-outlined text-[18px] shrink-0 ${t.text}`}>{t.icon}</span>
    </div>
  )
}

function ReportBadge({ status }) {
  const TONES = {
    OPEN: 'bg-amber-100 text-amber-900 border-amber-300',
    UNDER_REVIEW: 'bg-blue-50 text-blue-700 border-blue-300',
    RESOLVED: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    REOPENED: 'bg-rose-100 text-rose-800 border-rose-300',
  }
  return (
    <span className={`px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border shrink-0 ${TONES[status] || TONES.OPEN}`}>
      {String(status || '').replace(/_/g, ' ')}
    </span>
  )
}

function StatusChip({ status }) {
  const TONES = {
    ACTIVE: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    PENDING: 'bg-amber-100 text-amber-900 border-amber-300',
    SUSPENDED: 'bg-rose-100 text-rose-800 border-rose-300',
    DISABLED: 'bg-slate-100 text-slate-600 border-slate-200',
  }
  return (
    <span className={`px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border ${TONES[status] || TONES.DISABLED}`}>
      {status}
    </span>
  )
}
