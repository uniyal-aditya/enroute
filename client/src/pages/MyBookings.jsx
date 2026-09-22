import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import api, { getApiError } from '../api/client'
import StatusTimeline from '../components/StatusTimeline.jsx'
import { formatDateTime, whatsappLink, phoneCallLink } from '../utils/format.jsx'

/**
 * CommentForm — filer follow-up on an OPEN report. The backend enforces
 * ownership, OPEN-only state, and a per-report cap; this form collects the
 * update and appends the response to the card's comment list.
 */
function CommentForm({ reportId, onSubmitted }) {
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)

  const submit = async () => {
    if (body.trim().length < 3) return
    setSending(true)
    try {
      const res = await api.post(`/reports/${reportId}/comments`, { body: body.trim() })
      onSubmitted?.(res.data)
      setBody('')
      toast.success('Update sent to operations')
    } catch (err) {
      toast.error(getApiError(err, 'Could not add your update'))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <textarea
        rows={2}
        maxLength={1000}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Add an update for operations — new details, corrections, or what has changed…"
        className="w-full px-3 py-2 rounded-lg bg-surface-container-low border border-outline-variant/40 text-[12px] text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none resize-none"
      />
      <div className="flex justify-end">
        <button
          type="button"
          onClick={submit}
          disabled={sending || body.trim().length < 3}
          className="px-3.5 py-1.5 rounded-lg bg-primary text-on-primary font-label-sm text-[11px] uppercase font-bold disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
        >
          {sending ? 'Sending…' : 'Add Update'}
        </button>
      </div>
    </div>
  )
}

/**
 * My Bookings — customer consignments in the Stitch token system.
 * Logic preserved 1:1 (load, cancel, contact unlock); visuals follow the
 * reference's card/label recipes.
 */
export default function MyBookings() {
  const [bookings, setBookings] = useState([])
  const [myReports, setMyReports] = useState(null)
  const [feed, setFeed] = useState(null) // { unread_count, items }
  const [loading, setLoading] = useState(true)

  const loadBookings = () => {
    setLoading(true)
    api
      .get('/bookings/my-bookings')
      .then((res) => setBookings(Array.isArray(res.data) ? res.data : []))
      .catch(() => setBookings([]))
      .finally(() => setLoading(false))
    // Reports I filed — with operations' review status and outcome
    api
      .get('/reports/mine')
      .then((res) => setMyReports(Array.isArray(res.data) ? res.data : []))
      .catch(() => setMyReports([]))
    // Notification feed — status changes on the reports I filed
    api
      .get('/notifications/mine')
      .then((res) => setFeed(res.data))
      .catch(() => setFeed({ unread_count: 0, items: [] }))
  }

  const markAllRead = async () => {
    try {
      const res = await api.post('/notifications/mark-read', {})
      setFeed(res.data)
      // Keep the navbar bell in sync without a reload
      window.dispatchEvent(new Event('enroute-notif-refresh'))
    } catch {
      /* non-fatal */
    }
  }

  useEffect(() => {
    loadBookings()
  }, [])

  const handleCancelBooking = async (bookingId) => {
    if (!window.confirm('Are you sure you want to cancel this booking request?')) return
    try {
      await api.post(`/bookings/${bookingId}/cancel`)
      loadBookings()
    } catch (err) {
      toast.error(getApiError(err, 'Could not cancel booking'))
    }
  }

  const safeBookings = Array.isArray(bookings) ? bookings : []
  const pending = safeBookings.filter((b) => b.status === 'PENDING').length
  const confirmed = safeBookings.filter((b) => b.status === 'CONFIRMED').length
  const inTransit = safeBookings.filter((b) => b.status === 'IN_TRANSIT').length
  const completed = safeBookings.filter((b) => b.status === 'COMPLETED').length

  const KPI = ({ label, value, tone, sub }) => (
    <div className={`bg-surface-container-lowest rounded-xl p-3 shadow-sm border ${tone} flex flex-col gap-0.5`}>
      <span className="font-label-sm text-[10.5px] uppercase font-bold text-on-surface-variant">{label}</span>
      <span className="font-headline-lg text-[26px] font-bold text-on-surface leading-none">{value}</span>
      <span className="font-body-sm text-[11px] text-on-surface-variant">{sub}</span>
    </div>
  )

  return (
    <div className="px-space-md xl:px-space-lg pb-space-xl space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-outline-variant/40 pb-space-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-tertiary animate-pulse" />
            <span className="font-label-sm text-label-sm uppercase tracking-widest text-on-surface-variant font-bold">
              Shipper Consignment Hub
            </span>
          </div>
          <h1 className="font-headline-lg text-headline-lg uppercase font-bold text-on-surface tracking-tight mt-1">
            My Shipments &amp; Bookings
          </h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
            Track your consignment requests and coordinate directly with drivers after confirmation.
          </p>
        </div>
        <Link
          to="/"
          className="h-11 inline-flex items-center justify-center gap-2 px-5 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-headline-sm text-headline-sm uppercase tracking-wide font-bold transition-colors self-start"
        >
          <span className="material-symbols-outlined text-[18px]">search</span>
          Find New Route
        </Link>
      </div>

      {/* KPI strip — real counts from the API */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <KPI label="Total Bookings" value={safeBookings.length} tone="border-outline-variant/30" sub="All submitted consignments" />
        <KPI label="Pending Review" value={pending} tone="border-amber-300 bg-amber-50/60" sub="Awaiting driver confirmation" />
        <KPI label="Confirmed Active" value={confirmed} tone="border-tertiary/40 bg-tertiary/5" sub="Driver contact unlocked" />
        <KPI label="In Transit" value={inTransit} tone="border-primary/40 bg-primary/5" sub="Cargo moving on corridor" />
        <KPI label="Delivered" value={completed} tone="border-outline-variant/30" sub="Handover complete" />
      </div>

      {/* List */}
      {loading ? (
        <div className="bg-surface-container-lowest rounded-xl py-16 text-center border border-outline-variant/30 space-y-3">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="font-body-sm text-[12px] text-on-surface-variant">Loading shipment status…</p>
        </div>
      ) : safeBookings.length === 0 ? (
        <div className="bg-surface-container-lowest rounded-xl py-16 text-center border border-outline-variant/30 space-y-3">
          <span className="material-symbols-outlined text-[40px] text-on-surface-variant/40">inventory_2</span>
          <p className="font-headline-sm text-[17px] font-bold text-on-surface uppercase">No Shipments Placed Yet</p>
          <p className="font-body-sm text-[12px] text-on-surface-variant max-w-sm mx-auto">
            Find an active corridor going your way and request space for your cargo.
          </p>
          <Link
            to="/"
            className="inline-flex h-11 items-center justify-center gap-2 px-5 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-headline-sm text-headline-sm uppercase tracking-wide font-bold transition-colors"
          >
            Browse Active Corridors
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {safeBookings.map((b) => {
            const contactPhone = b.contact_phone || b.route?.contact_phone || b.route?.driver?.phone
            return (
              <div
                key={b.id}
                className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm border border-outline-variant/30 space-y-3"
              >
                {/* Header row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant/40 pb-2.5">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-headline-sm text-[17px] uppercase font-bold text-on-surface tracking-tight">
                        {b.pickup_location} <span className="text-primary">→</span> {b.drop_location}
                      </span>
                      <StatusBadge status={b.status} />
                    </div>
                    <div className="font-body-sm text-[11.5px] text-on-surface-variant mt-0.5 flex flex-wrap items-center gap-x-2">
                      <span>Cargo ID: ER-{String(b.id).padStart(4, '0')}</span>
                      <span>•</span>
                      <span>Corridor: {b.route?.origin} → {b.route?.destination}</span>
                      <span>•</span>
                      <span>Departure: {formatDateTime(b.route?.departure_date)}</span>
                      <span>•</span>
                      <span>{b.route?.truck_type}</span>
                    </div>
                  </div>
                  {b.status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => handleCancelBooking(b.id)}
                      className="h-9 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-low font-label-md text-label-md uppercase font-bold text-on-surface hover:border-primary/40 transition-colors self-start"
                    >
                      Cancel Request
                    </button>
                  )}
                </div>

                {/* Status stepper */}
                <StatusTimeline status={b.status} />

                {/* Details */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 bg-surface-container-low rounded-lg p-3 border border-outline-variant/30 font-body-sm text-[12px] text-on-surface">
                  <div>
                    <span className="font-label-sm text-[10.5px] uppercase font-bold text-on-surface-variant block">Pickup Hub</span>
                    {b.pickup_location}
                  </div>
                  <div>
                    <span className="font-label-sm text-[10.5px] uppercase font-bold text-on-surface-variant block">Drop Location</span>
                    {b.drop_location}
                  </div>
                  <div>
                    <span className="font-label-sm text-[10.5px] uppercase font-bold text-on-surface-variant block">Cargo Description</span>
                    {b.goods_description}
                  </div>
                  <div>
                    <span className="font-label-sm text-[10.5px] uppercase font-bold text-on-surface-variant block">Estimated Weight</span>
                    {b.estimated_weight}
                  </div>
                </div>

                {/* The customer's own recorded lawful-cargo attestation */}
                {b.cargo_declared_at && (
                  <p className="text-[11px] text-emerald-700 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">verified_user</span>
                    Cargo declared {new Date(b.cargo_declared_at).toLocaleDateString('en-IN', {
                      day: 'numeric', month: 'short', year: 'numeric',
                    })}
                    {b.cargo_proof_ref ? ` · Doc ref: ${b.cargo_proof_ref}` : ''}
                  </p>
                )}

                {/* Parcel handoff codes — the customer's possession tokens.
                    Pickup code: show the driver at handoff. Delivery code:
                    give it to the recipient. Hidden once each step verifies. */}
                {(b.pickup_code || b.delivery_code) && (
                  <div className="rounded-lg border border-secondary/40 bg-secondary/5 p-3 flex flex-col gap-2">
                    <div className="font-label-md text-[12px] uppercase font-bold text-on-surface flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-secondary">pin</span>
                      Parcel Verification Codes
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {b.pickup_code && (
                        <div className="rounded-lg bg-surface-container-lowest border border-outline-variant/40 p-2.5">
                          <span className="font-label-sm text-[10px] uppercase font-bold text-on-surface-variant block">
                            Pickup code — show the driver
                          </span>
                          <span className="font-headline-lg text-[24px] font-bold tracking-[0.25em] text-secondary">
                            {b.pickup_code}
                          </span>
                        </div>
                      )}
                      {b.delivery_code && (
                        <div className="rounded-lg bg-surface-container-lowest border border-outline-variant/40 p-2.5">
                          <span className="font-label-sm text-[10px] uppercase font-bold text-on-surface-variant block">
                            Delivery code — give the recipient
                          </span>
                          <span className="font-headline-lg text-[24px] font-bold tracking-[0.25em] text-tertiary">
                            {b.delivery_code}
                          </span>
                        </div>
                      )}
                    </div>
                    <p className="font-body-sm text-[11px] text-on-surface-variant">
                      The driver enters the pickup code to start transit and the delivery code to complete
                      the handover. Never share these outside your consignment.
                    </p>
                  </div>
                )}

                {/* Driver contact — unlocked after confirmation (real flow) */}
                {['CONFIRMED', 'IN_TRANSIT'].includes(b.status) && contactPhone && (
                  <div className="rounded-lg border border-tertiary/40 bg-tertiary/5 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-label-md text-label-md uppercase font-bold text-on-surface flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[18px] text-tertiary">contact_phone</span>
                        Driver Contact Unlocked
                      </div>
                      <p className="font-body-sm text-[12px] text-on-surface-variant">
                        Driver: <span className="font-bold text-on-surface">{b.route?.driver?.name || 'Transporter'}</span>
                        {' • '}Phone: <span className="font-code-telemetry text-[11px] font-bold text-on-surface">{contactPhone}</span>
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <a
                        href={phoneCallLink(contactPhone)}
                        className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg bg-tertiary text-white font-label-md text-label-md uppercase font-bold transition-colors"
                      >
                        <span className="material-symbols-outlined text-[16px]">call</span>
                        Call Driver
                      </a>
                      <a
                        href={whatsappLink(
                          contactPhone,
                          `Hi ${b.route?.driver?.name || 'Driver'}, I have a confirmed booking on your ${b.route?.origin} → ${b.route?.destination} route.`
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg bg-surface-container-low border border-outline-variant/40 font-label-md text-label-md uppercase font-bold text-on-surface transition-colors"
                      >
                        <span className="material-symbols-outlined text-[16px]">chat</span>
                        WhatsApp
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Reports I filed — real review status + operations outcome */}
      <div id="activity" className="pt-2 flex flex-col gap-3 scroll-mt-24">
        <div className="flex items-center gap-2 border-b border-outline-variant/40 pb-2">
          <span className="material-symbols-outlined text-[20px] text-on-surface-variant">gavel</span>
          <h2 className="font-headline-sm text-[16px] uppercase font-bold text-on-surface tracking-tight">
            Reports I Filed
          </h2>
          {myReports && myReports.length > 0 && (
            <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border bg-surface-container text-on-surface-variant border-outline-variant/40">
              {myReports.length}
            </span>
          )}
          {/* Unread activity badge — updates as operations acts on reports */}
          {feed && feed.unread_count > 0 && (
            <span
              data-testid="notif-badge"
              className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-error text-white font-label-sm text-[10.5px] uppercase font-bold"
            >
              <span className="material-symbols-outlined text-[13px]">notifications</span>
              {feed.unread_count} new
            </span>
          )}
        </div>
        {/* Activity feed — notifications pushed when operations acts on my reports */}
        {feed && feed.items.length > 0 && (
          <div
            data-testid="notif-feed"
            className="bg-surface-container-lowest rounded-xl border border-outline-variant/30 divide-y divide-outline-variant/30"
          >
            <div className="px-3.5 py-2 flex items-center justify-between">
              <span className="font-label-md text-label-md uppercase font-bold text-on-surface-variant flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px]">notifications_active</span>
                Recent Activity
              </span>
              {feed.unread_count > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="font-label-sm text-[10.5px] uppercase font-bold text-primary hover:underline"
                >
                  Mark all read
                </button>
              )}
            </div>
            {feed.items.slice(0, 6).map((n) => (
              <div
                key={n.id}
                className={`px-3.5 py-2.5 flex items-start gap-2.5 ${n.is_read ? '' : 'bg-primary/5'}`}
              >
                <span
                  className={`material-symbols-outlined text-[18px] mt-0.5 ${
                    n.type === 'BOOKING_STATUS'
                      ? n.title.includes('accepted')
                        ? 'text-emerald-600'
                        : n.title.includes('declined')
                        ? 'text-error'
                        : 'text-secondary'
                      : n.is_read
                      ? 'text-on-surface-variant/50'
                      : 'text-primary'
                  }`}
                >
                  {n.is_read && n.type !== 'BOOKING_STATUS' ? 'notifications' : 'fiber_manual_record'}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="font-label-md text-[12.5px] font-bold text-on-surface truncate">
                      {n.title}
                    </p>
                    <span className="font-code-telemetry text-[10px] text-on-surface-variant shrink-0">
                      {formatDateTime(n.created_at)}
                    </span>
                  </div>
                  {n.body && (
                    <p className="font-body-sm text-[11.5px] text-on-surface-variant mt-0.5">{n.body}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {!myReports && (
          <p className="font-body-sm text-[12px] text-on-surface-variant">Loading report status…</p>
        )}
        {myReports && myReports.length === 0 && (
          <p className="font-body-sm text-[12px] text-on-surface-variant bg-surface-container-lowest rounded-xl border border-outline-variant/30 p-4">
            No reports filed. If something goes wrong, report a driver, a booking, or suspicious
            activity from the marketplace cards — Enroute operations reviews every report.
          </p>
        )}
        {(myReports || []).map((r) => (
          <div
            key={r.id}
            className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm border border-outline-variant/30 flex flex-col gap-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <ReportStateBadge status={r.status} />
                <span className="font-code-telemetry text-[11px] text-on-surface-variant">#{r.id}</span>
              </div>
              <span className="font-code-telemetry text-[11px] text-on-surface-variant">
                Filed {new Date(r.created_at).toLocaleDateString()}
              </span>
            </div>
            <p className="font-headline-sm text-[15px] font-bold text-on-surface">{r.title}</p>
            {r.description && (
              <p className="font-body-sm text-[12px] text-on-surface-variant">{r.description}</p>
            )}
            {/* Filer follow-ups while the report is still open */}
            {r.comments && r.comments.length > 0 && (
              <div className="flex flex-col gap-1.5">
                {r.comments.map((cm) => (
                  <div key={cm.id} className="p-2 rounded-lg bg-surface-container-low border border-outline-variant/30">
                    <p className="font-body-sm text-[12px] text-on-surface">{cm.body}</p>
                    <span className="font-code-telemetry text-[10px] text-on-surface-variant">
                      Your update · {new Date(cm.created_at).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {/* Follow-ups stay open through review — only RESOLVED closes the thread */}
            {['OPEN', 'UNDER_REVIEW', 'REOPENED'].includes(r.status) && (
              <CommentForm
                reportId={r.id}
                onSubmitted={(cm) =>
                  setMyReports((rs) =>
                    rs.map((x) => (x.id === r.id ? { ...x, comments: [...(x.comments || []), cm] } : x))
                  )
                }
              />
            )}
            <div className="font-body-sm text-[11.5px] text-on-surface-variant flex flex-wrap items-center gap-x-2">
              <span className="px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border bg-surface-container border-outline-variant/40">
                {String(r.category).replace(/_/g, ' ').toLowerCase()}
              </span>
              {r.reported_user && <span>Against: {r.reported_user.name}</span>}
              {r.booking_id && <span>· ENR-BK-{r.booking_id}</span>}
              {r.route && (
                <span className="truncate">
                  · {r.route.origin} → {r.route.destination}
                </span>
              )}
            </div>
            {(r.action_taken || r.admin_note || r.resolved_at) && (
              <div className="p-2.5 rounded-lg bg-surface-container-low border border-outline-variant/30 flex flex-col gap-1">
                <span className="font-label-sm text-[10px] uppercase font-bold text-on-surface-variant">
                  Operations outcome
                </span>
                {r.action_taken && (
                  <p className="font-body-sm text-[12px] text-on-surface">{r.action_taken}</p>
                )}
                {r.admin_note && (
                  <p className="font-body-sm text-[11.5px] text-on-surface-variant">{r.admin_note}</p>
                )}
                {r.resolved_at && (
                  <p className="font-code-telemetry text-[10.5px] text-on-surface-variant">
                    Closed {new Date(r.resolved_at).toLocaleDateString()}
                  </p>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function ReportStateBadge({ status }) {
  const TONES = {
    OPEN: 'bg-amber-100 text-amber-900 border-amber-300',
    UNDER_REVIEW: 'bg-blue-50 text-blue-700 border-blue-300',
    RESOLVED: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    REOPENED: 'bg-rose-100 text-rose-800 border-rose-300',
  }
  return (
    <span className={`px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border ${TONES[status] || TONES.OPEN}`}>
      {String(status || '').replace(/_/g, ' ')}
    </span>
  )
}

function StatusBadge({ status }) {
  const TONES = {
    PENDING: 'bg-amber-100 text-amber-900 border-amber-300',
    CONFIRMED: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    IN_TRANSIT: 'bg-orange-100 text-orange-800 border-orange-300',
    COMPLETED: 'bg-emerald-600 text-white border-emerald-600',
    REJECTED: 'bg-rose-100 text-rose-800 border-rose-300',
    CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
  }
  return (
    <span className={`px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border ${TONES[status] || TONES.CANCELLED}`}>
      {(status || '').replace('_', ' ')}
    </span>
  )
}
