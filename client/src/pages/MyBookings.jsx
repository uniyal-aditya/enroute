import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import api, { getApiError } from '../api/client'
import StatusTimeline from '../components/StatusTimeline.jsx'
import { formatDateTime, whatsappLink, phoneCallLink } from '../utils/format.jsx'

/**
 * My Bookings — customer consignments in the Stitch token system.
 * Logic preserved 1:1 (load, cancel, contact unlock); visuals follow the
 * reference's card/label recipes.
 */
export default function MyBookings() {
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)

  const loadBookings = () => {
    setLoading(true)
    api
      .get('/bookings/my-bookings')
      .then((res) => setBookings(Array.isArray(res.data) ? res.data : []))
      .catch(() => setBookings([]))
      .finally(() => setLoading(false))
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
    </div>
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
