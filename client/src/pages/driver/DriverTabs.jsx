import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import api, { getApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext.jsx'
import LocationPicker from '../../components/LocationPicker.jsx'
import { ShipperTrustBadge } from '../../components/TrustBadge.jsx'
import ReportModal from '../../components/ReportModal.jsx'
import { formatDateTime, phoneCallLink, whatsappLink } from '../../utils/format.jsx'
import { DEMO_DRIVER_NAME } from './demoData'

/* ------------------------------------------------------------------ */
/* Shared input styles (cockpit-consistent)                            */
/* ------------------------------------------------------------------ */

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-300 text-[13px] text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none'
const labelCls = 'font-label-sm text-[10px] uppercase font-bold text-slate-600 block mb-1'

function haversineKm(a, b) {
  const R = 6371
  const toRad = (d) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

/* ------------------------------------------------------------------ */
/* CAPACITY TAB — publish spare truck capacity (existing POST /routes/) */
/* ------------------------------------------------------------------ */

const ROUTE_PRESETS = [
  {
    title: 'Dehradun ➔ Delhi NCR',
    origin: 'Dehradun Transport Nagar, UK',
    destination: 'Okhla Phase 3 / Connaught Place, New Delhi',
    originPoint: { lat: 30.3165, lng: 78.0322 },
    destPoint: { lat: 28.6139, lng: 77.209 },
    distance: '245',
    rate: '18.5',
    space: '1.2 Tons',
  },
  {
    title: 'Haridwar ➔ Chandigarh',
    origin: 'Haridwar Industrial Area, UK',
    destination: 'Chandigarh Industrial Area Phase 1',
    originPoint: { lat: 29.9457, lng: 78.1642 },
    destPoint: { lat: 30.7333, lng: 76.7794 },
    distance: '205',
    rate: '19.0',
    space: '800 kg spare capacity',
  },
  {
    title: 'Rishikesh ➔ Delhi',
    origin: 'Rishikesh, Uttarakhand',
    destination: 'New Delhi, Delhi',
    originPoint: { lat: 30.0869, lng: 78.2676 },
    destPoint: { lat: 28.6139, lng: 77.209 },
    distance: '242',
    rate: '16.0',
    space: '750 kg free capacity',
  },
]

function CreateListingForm({ onCreated }) {
  const { user } = useAuth()
  const [originPoint, setOriginPoint] = useState(null)
  const [destPoint, setDestPoint] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  // Legality declaration — required before a listing can be published
  const [cargoDeclared, setCargoDeclared] = useState(false)
  const [proofRef, setProofRef] = useState('')
  const [form, setForm] = useState({
    origin: '',
    destination: '',
    departure_date: '',
    distance_km: '',
    truck_type: user?.truck_type || 'Tata 407',
    truck_capacity: user?.truck_capacity || '2.5 Tons',
    available_space: '1.2 Tons',
    rate_per_km: '18.5',
    flat_rate: '',
    description: '',
    contact_phone: user?.phone || '',
  })

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const applyPreset = (preset) => {
    setOriginPoint(preset.originPoint)
    setDestPoint(preset.destPoint)
    setForm((f) => ({
      ...f,
      origin: preset.origin,
      destination: preset.destination,
      distance_km: preset.distance,
      rate_per_km: preset.rate,
      available_space: preset.space,
      description: `Direct highway run along ${preset.title}. Covered waterproof container space available.`,
    }))
  }

  useEffect(() => {
    if (originPoint && destPoint) {
      const calculated = Math.round(haversineKm(originPoint, destPoint))
      setForm((f) => ({ ...f, distance_km: calculated > 0 ? calculated.toString() : f.distance_km }))
    }
  }, [originPoint, destPoint])

  const onSubmit = async (e) => {
    e.preventDefault()
    if (!originPoint || !destPoint) {
      toast.error('Please pinpoint both Origin and Destination coordinates on the map or select a preset.')
      return
    }
    setSubmitting(true)
    try {
      const payload = {
        ...form,
        origin: form.origin.trim(),
        destination: form.destination.trim(),
        origin_lat: originPoint.lat,
        origin_lng: originPoint.lng,
        dest_lat: destPoint.lat,
        dest_lng: destPoint.lng,
        distance_km: parseFloat(form.distance_km) || 0,
        rate_per_km: parseFloat(form.rate_per_km) || 0,
        flat_rate: form.flat_rate ? parseFloat(form.flat_rate) : null,
        cargo_declared: cargoDeclared,
        proof_ref: proofRef.trim() || null,
      }
      await api.post('/routes/', payload)
      toast.success('Route corridor published to live marketplace!')
      onCreated()
    } catch (err) {
      toast.error(getApiError(err, 'Could not create listing'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 flex flex-col gap-4">
      <div className="border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-1.5 text-orange-600 font-label-md text-[12px] uppercase font-bold tracking-wider">
          <span className="material-symbols-outlined text-[18px]">local_shipping</span>
          Publish Spare Truck Capacity
        </div>
        <h2 className="font-headline-sm text-[17px] uppercase font-bold text-slate-900 mt-0.5">
          Post Highway Corridor
        </h2>
        <p className="font-body-sm text-[11.5px] text-slate-500">
          List available payload space on your scheduled route to receive consignment requests.
        </p>
      </div>

      {/* 1-Click Highway Presets */}
      <div className="flex flex-col gap-1.5">
        <label className="font-label-sm text-[10.5px] uppercase font-bold text-slate-700 flex items-center gap-1">
          <span className="material-symbols-outlined text-amber-500 text-[16px]">bolt</span>
          1-Click Highway Presets
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {ROUTE_PRESETS.map((p) => (
            <button
              key={p.title}
              type="button"
              onClick={() => applyPreset(p)}
              className="rounded-lg border border-slate-200 bg-slate-50 hover:bg-orange-50/60 hover:border-orange-200 p-2.5 text-left transition-colors cursor-pointer"
            >
              <div className="font-headline-sm text-[13px] font-bold text-slate-900 truncate">{p.title}</div>
              <div className="font-code-telemetry text-[11px] text-slate-500">
                {p.distance} km • ₹{p.rate}/km • {p.space}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Origin / Destination */}
      <div className="grid grid-cols-1 gap-3">
        <div>
          <label className={labelCls}>Origin City / Transport Hub</label>
          <input
            required
            maxLength={100}
            className={inputCls}
            placeholder="e.g. Dehradun Transport Nagar"
            value={form.origin}
            onChange={set('origin')}
          />
        </div>
        <div>
          <label className={labelCls}>Destination / Unloading Point</label>
          <input
            required
            maxLength={100}
            className={inputCls}
            placeholder="e.g. Okhla Phase 3, New Delhi"
            value={form.destination}
            onChange={set('destination')}
          />
        </div>
      </div>

      {/* Coordinates Pickers (existing LocationPicker component) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <LocationPicker label="Origin Coordinates" value={originPoint} onChange={setOriginPoint} />
        <LocationPicker label="Destination Coordinates" value={destPoint} onChange={setDestPoint} />
      </div>

      {/* Date, Distance, Rate */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div>
          <label className={labelCls}>Departure Date &amp; Time</label>
          <input
            type="datetime-local"
            required
            className="w-full h-10 px-2.5 rounded-lg border border-slate-300 text-[12px] text-slate-900 focus:border-blue-600 focus:outline-none"
            value={form.departure_date}
            onChange={set('departure_date')}
          />
        </div>
        <div>
          <label className={labelCls}>Est. Distance (km)</label>
          <input
            type="number"
            step="0.1"
            required
            className={inputCls}
            placeholder="245"
            value={form.distance_km}
            onChange={set('distance_km')}
          />
        </div>
        <div>
          <label className={labelCls}>Rate / km (₹/km)</label>
          <input
            type="number"
            step="0.1"
            required
            className={inputCls}
            placeholder="18.5"
            value={form.rate_per_km}
            onChange={set('rate_per_km')}
          />
        </div>
      </div>

      {/* Vehicle Specs & Space */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div>
          <label className={labelCls}>Truck Model / Type</label>
          <input
            required
            maxLength={50}
            className={inputCls}
            placeholder="e.g. Tata 407"
            value={form.truck_type}
            onChange={set('truck_type')}
          />
        </div>
        <div>
          <label className={labelCls}>Total Capacity</label>
          <input
            required
            maxLength={50}
            className={inputCls}
            placeholder="2.5 Tons"
            value={form.truck_capacity}
            onChange={set('truck_capacity')}
          />
        </div>
        <div>
          <label className={labelCls}>Available Free Space</label>
          <input
            required
            maxLength={50}
            className={inputCls}
            placeholder="1.2 Tons"
            value={form.available_space}
            onChange={set('available_space')}
          />
        </div>
      </div>

      {/* Driver Contact & Notes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className={labelCls}>Driver Phone Number</label>
          <input
            required
            maxLength={20}
            className={inputCls}
            placeholder="9876543210"
            value={form.contact_phone}
            onChange={set('contact_phone')}
          />
        </div>
        <div>
          <label className={labelCls}>Full Flat Rate (Optional ₹)</label>
          <input
            type="number"
            step="100"
            className={inputCls}
            placeholder="e.g. 4500"
            value={form.flat_rate}
            onChange={set('flat_rate')}
          />
        </div>
      </div>

      <div>
        <label className={labelCls}>Route Notes &amp; Cargo Preference</label>
        <textarea
          rows={2}
          maxLength={500}
          className="w-full p-2.5 rounded-lg border border-slate-300 text-[13px] text-slate-900 focus:border-blue-600 focus:outline-none"
          placeholder="Direct highway run. Waterproof covered body. Quick highway drop-offs accepted."
          value={form.description}
          onChange={set('description')}
        />
      </div>

      {/* Lawful-cargo declaration — recorded with the driver's identity and
          reviewed by Enroute operations before the listing goes public */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col gap-2">
        <label className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={cargoDeclared}
            onChange={(e) => setCargoDeclared(e.target.checked)}
            className="mt-0.5 w-4.5 h-4.5 accent-orange-600 cursor-pointer"
          />
          <span className="font-body-sm text-[12px] text-slate-700 leading-snug">
            <strong className="text-slate-900">Legality declaration (required):</strong> I declare that all cargo
            carried on this route is lawful, properly documented, and that I hold valid licenses and permits
            for its transport. I understand Enroute operations reviews this listing and that a false
            declaration leads to permanent account suspension.
          </span>
        </label>
        <div>
          <label className="font-label-sm text-[10.5px] uppercase font-bold text-slate-700 flex items-center gap-1">
            <span className="material-symbols-outlined text-amber-500 text-[15px]">description</span>
            Proof reference (optional)
          </label>
          <input
            value={proofRef}
            onChange={(e) => setProofRef(e.target.value)}
            maxLength={120}
            placeholder="e.g. transport permit / waybill / license no."
            className="mt-1 w-full p-2.5 rounded-lg border border-slate-300 text-[13px] text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <p className="font-body-sm text-[10.5px] text-slate-500 mt-1">
            Shown only to Enroute operations during listing review — never on the public marketplace.
          </p>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting || !cargoDeclared}
        className="w-full h-12 rounded-xl bg-orange-600 hover:bg-orange-700 active:scale-98 text-white font-headline-sm text-[16px] uppercase tracking-wider font-bold flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50"
      >
        <span className="material-symbols-outlined text-[20px]">add_circle</span>
        {submitting ? 'Publishing Corridor…' : cargoDeclared ? 'Publish Route to Live Marketplace' : 'Declare Lawful Cargo to Publish'}
      </button>
    </form>
  )
}

const DECLARATION_EXPIRY_DAYS = 90

const isExpiredDeclaration = (listing) => {
  if (!listing?.cargo_declared_at) return false
  const ageDays = Math.floor((Date.now() - new Date(listing.cargo_declared_at).getTime()) / 86400000)
  return ageDays >= DECLARATION_EXPIRY_DAYS
}

export function CapacityTab({ myListings, onCreated }) {
  const [reAttestingId, setReAttestingId] = useState(null)
  const [proofRef, setProofRef] = useState('')
  const [busyId, setBusyId] = useState(null)

  const reAttest = async (listing) => {
    setBusyId(listing.id)
    try {
      await api.post(`/routes/my-listings/${listing.id}/re-attest`, {
        cargo_declared: true,
        proof_ref: proofRef.trim() || null,
      })
      toast.success('Declaration renewed — listing sent back to operations for re-approval.')
      setReAttestingId(null)
      setProofRef('')
      onCreated?.() // refresh the listing list
    } catch (err) {
      toast.error(getApiError(err, 'Could not re-attest'))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <CreateListingForm onCreated={onCreated} />

      {/* Published Corridors */}
      {myListings.length > 0 && (
        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 flex flex-col gap-2.5">
          <h3 className="font-headline-sm text-[15px] uppercase font-bold text-slate-900">
            Your Published Corridors ({myListings.length})
          </h3>
          <div className="space-y-2">
            {myListings.map((l) => {
              const expired = isExpiredDeclaration(l)
              return (
                <div key={l.id} className={`p-3 bg-slate-50 rounded-lg border text-xs space-y-1.5 ${expired ? 'border-amber-300 bg-amber-50/60' : 'border-slate-200'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-headline-sm text-[14px] font-bold text-slate-900 truncate">
                      {l.origin} ➔ {l.destination}
                    </span>
                    <span className={`font-label-sm text-[10px] px-2 py-0.5 rounded font-bold shrink-0 ${expired ? 'bg-amber-200 text-amber-900' : 'bg-blue-100 text-blue-800'}`}>
                      {expired ? 'DECLARATION EXPIRED' : l.status}
                    </span>
                  </div>
                  {expired && (
                    <p className="text-amber-800 font-body-sm text-[11.5px]">
                      Your legality declaration on this route is older than {DECLARATION_EXPIRY_DAYS} days, so the
                      listing is hidden from the marketplace until you re-attest and operations re-approves.
                    </p>
                  )}
                  {reAttestingId === l.id ? (
                    <div className="space-y-2 pt-1">
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input type="checkbox" defaultChecked readOnly className="mt-0.5 w-4 h-4 accent-orange-600" />
                        <span className="text-slate-700 leading-snug">
                          I re-attest that all cargo on this route is lawful, properly documented, and covered by
                          valid licenses/permits today.
                        </span>
                      </label>
                      <input
                        value={proofRef}
                        onChange={(e) => setProofRef(e.target.value)}
                        maxLength={120}
                        placeholder="Updated proof ref (optional) — e.g. renewed permit no."
                        className="w-full p-2 rounded border border-slate-300 text-[12px] focus:border-blue-600 focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => { setReAttestingId(null); setProofRef('') }}
                          className="flex-1 h-8 rounded bg-slate-200 text-slate-700 font-label-md text-[11px] font-bold uppercase cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => reAttest(l)}
                          disabled={busyId === l.id}
                          className="flex-1 h-8 rounded bg-orange-600 hover:bg-orange-700 text-white font-label-md text-[11px] font-bold uppercase cursor-pointer disabled:opacity-60"
                        >
                          {busyId === l.id ? 'Submitting…' : 'Re-attest & Submit for Review'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 truncate">{formatDateTime(l.departure_date)}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-bold text-orange-600">₹{l.rate_per_km}/km</span>
                        {expired && (
                          <button
                            type="button"
                            onClick={() => { setReAttestingId(l.id); setProofRef(l.proof_ref || '') }}
                            className="h-7 px-2.5 rounded bg-amber-500 hover:bg-amber-600 text-white font-label-md text-[10.5px] font-bold uppercase cursor-pointer"
                          >
                            Re-attest
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* BOOKINGS TAB — shipper requests: accept / decline / contact         */
/* ------------------------------------------------------------------ */

const STAGE_LABELS = {
  CONFIRMED: 'AWAITING PICKUP',
  IN_TRANSIT: 'IN TRANSIT',
  COMPLETED: 'DELIVERED',
}

export function BookingsTab({
  driverBookings,
  pendingBookings,
  confirmedBookings,
  onBookingAction,
  onAdvanceBooking,
  advancingId,
}) {
  // Shipper vetting: any request/consignment can be reported to operations
  const [reportTarget, setReportTarget] = useState(null)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-headline-md text-[18px] uppercase font-bold text-slate-900">
          Shipper Requests ({driverBookings.length})
        </h2>
        <span className="font-code-telemetry text-[11px] text-slate-500 shrink-0">
          {pendingBookings.length} Pending
        </span>
      </div>

      {/* Pending Requests */}
      {pendingBookings.length > 0 ? (
        pendingBookings.map((b) => (
          <div
            key={b.id}
            className="bg-amber-50 rounded-xl p-4 border border-amber-300 shadow-sm flex flex-col gap-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col min-w-0">
                <span className="font-label-sm text-[10px] uppercase font-bold text-amber-800 bg-amber-200/70 px-2 py-0.5 rounded truncate">
                  {shortCityOf(b.route?.origin)} ➔ {shortCityOf(b.route?.destination)}
                </span>
                <div className="flex items-center gap-2 flex-wrap mt-1">
                  <span className="font-headline-sm text-[15px] font-bold text-slate-900 truncate">
                    {b.customer?.name || 'Shipper'}
                  </span>
                  {/* Real shipper trust signals (phone verification / account state) */}
                  <ShipperTrustBadge customer={b.customer} />
                </div>
              </div>
              <div className="flex items-start gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-900 font-label-sm text-[10px] font-bold">
                  ACTION REQUIRED
                </span>
                <button
                  type="button"
                  onClick={() => setReportTarget(b)}
                  title="Report this shipper to Enroute operations"
                  aria-label={`Report shipper ${b.customer?.name || ''}`}
                  className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-300 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">flag</span>
                </button>
              </div>
            </div>

            <div className="bg-white p-3 rounded-lg border border-amber-200 text-[12px] space-y-1 text-slate-700">
              <div>
                <strong>Pickup:</strong> {b.pickup_location}
              </div>
              <div>
                <strong>Drop:</strong> {b.drop_location}
              </div>
              <div>
                <strong>Cargo:</strong> {b.goods_description}
              </div>
              <div>
                <strong>Weight:</strong> {b.estimated_weight}
              </div>
              {/* Shipper's lawful-cargo attestation, recorded at request time */}
              <div className="pt-1.5 border-t border-amber-100 flex flex-col gap-1">
                {b.cargo_declared_at ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                    <span className="material-symbols-outlined text-[15px]">verified_user</span>
                    Cargo declared {new Date(b.cargo_declared_at).toLocaleDateString('en-IN', {
                      day: 'numeric', month: 'short', year: 'numeric',
                    })}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-700 font-bold">
                    <span className="material-symbols-outlined text-[15px]">warning</span>
                    No cargo declaration on file
                  </span>
                )}
                {b.cargo_proof_ref && (
                  <span className="font-mono text-[11px] text-slate-600">
                    Doc ref: {b.cargo_proof_ref}
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => onBookingAction(b.id, 'CONFIRMED')}
                className="h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-headline-sm text-[13px] uppercase font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">check_circle</span>
                Accept Load
              </button>
              <button
                onClick={() => onBookingAction(b.id, 'REJECTED')}
                className="h-10 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-headline-sm text-[13px] uppercase font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">cancel</span>
                Decline
              </button>
            </div>
          </div>
        ))
      ) : (
        <div className="bg-white rounded-xl p-8 text-center border border-slate-200 space-y-2">
          <span className="material-symbols-outlined text-[36px] text-slate-300">receipt_long</span>
          <p className="font-headline-sm text-[16px] font-bold text-slate-800 uppercase">
            No Pending Requests
          </p>
          <p className="font-body-sm text-[12px] text-slate-500">
            New consignment requests from shippers will appear here for 1-click confirmation.
          </p>
        </div>
      )}

      {/* Confirmed list */}
      {confirmedBookings.length > 0 && (
        <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-3">
          <h3 className="font-headline-sm text-[15px] uppercase font-bold text-slate-900">
            Confirmed Consignments ({confirmedBookings.length})
          </h3>
          {confirmedBookings.map((bk) => (
            <div key={bk.id} className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <span className="font-bold text-slate-900 truncate">{bk.goods_description}</span>
                <ShipperTrustBadge customer={bk.customer} />
                {bk.cargo_declared_at && (
                  <span
                    title="Shipper declared lawful cargo at request time"
                    className="inline-flex items-center gap-0.5 text-emerald-700"
                  >
                    <span className="material-symbols-outlined text-[14px]">verified_user</span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`font-label-sm text-[9.5px] px-2 py-0.5 rounded font-bold ${
                    bk.status === 'IN_TRANSIT'
                      ? 'bg-orange-100 text-orange-800'
                      : bk.status === 'COMPLETED'
                      ? 'bg-slate-200 text-slate-700'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {STAGE_LABELS[bk.status] || bk.status}
                </span>
                <button
                  type="button"
                  onClick={() => setReportTarget(bk)}
                  title="Report this shipper to Enroute operations"
                  aria-label={`Report shipper ${bk.customer?.name || ''}`}
                  className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-300 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">flag</span>
                </button>
              </div>
            </div>
              <div className="text-slate-600">
                <div className="truncate">
                  {bk.pickup_location} ➔ {bk.drop_location}
                </div>
                <div>Weight: {bk.estimated_weight}</div>
              </div>
              {(bk.status === 'CONFIRMED' || bk.status === 'IN_TRANSIT') && onAdvanceBooking && (
                <button
                  onClick={() => onAdvanceBooking(bk.id, `ENR-BK-${bk.id}`)}
                  disabled={advancingId === bk.id}
                  className="w-full h-8 rounded bg-orange-600 hover:bg-orange-700 text-white font-label-md text-[11px] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer transition-colors disabled:opacity-60"
                  type="button"
                >
                  <span className="material-symbols-outlined text-[14px]">
                    {bk.status === 'IN_TRANSIT' ? 'task_alt' : 'local_shipping'}
                  </span>
                  {advancingId === bk.id ? 'Saving…' : bk.status === 'IN_TRANSIT' ? 'Mark Delivered' : 'Start Transit'}
                </button>
              )}
              <div className="flex gap-2 pt-1 border-t border-slate-200">
                {bk.customer_phone && (
                  <a
                    href={phoneCallLink(bk.customer_phone)}
                    className="flex-1 h-8 rounded bg-emerald-600 text-white font-label-md text-[11px] font-bold uppercase flex items-center justify-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[14px]">call</span>
                    Call Shipper
                  </a>
                )}
                {bk.customer_phone && (
                  <a
                    href={whatsappLink(
                      bk.customer_phone,
                      `Hi, regarding your confirmed Enroute consignment for ${bk.goods_description}.`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 h-8 rounded bg-slate-100 text-slate-800 font-label-md text-[11px] font-bold uppercase flex items-center justify-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[14px]">chat</span>
                    WhatsApp
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {reportTarget && (
        <ReportModal
          targetName={reportTarget.customer?.name || 'Shipper'}
          contextLine={`ENR-BK-${reportTarget.id}`}
          reportedUserId={reportTarget.customer?.id}
          bookingId={reportTarget.id}
          routeId={reportTarget.route_id}
          onClose={() => setReportTarget(null)}
          onReported={() => setReportTarget(null)}
        />
      )}
    </div>
  )
}

function shortCityOf(name) {
  if (!name) return '—'
  return String(name).split(',')[0].trim()
}

/* ------------------------------------------------------------------ */
/* PROFILE TAB — driver identity + vehicle + mode switch               */
/* ------------------------------------------------------------------ */

export function ProfileTab({ name, profile, onSwitchRole, onSignOut }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 flex flex-col gap-3">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
          <div className="w-14 h-14 rounded-full bg-orange-600 flex items-center justify-center text-white font-headline-lg text-[22px] font-bold shadow-sm shrink-0">
            {(name || DEMO_DRIVER_NAME).charAt(0).toUpperCase()}
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-headline-sm text-[18px] font-bold text-slate-900 uppercase truncate">
              {name || DEMO_DRIVER_NAME}
            </span>
            <span className="font-label-sm text-[11px] text-emerald-700 font-bold uppercase flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-ping"></span>
              Driver Profile
            </span>
            <span className="font-code-telemetry text-[11px] text-slate-500 mt-0.5 truncate">
              {profile?.phone || '—'} · {profile?.email || '—'}
            </span>
          </div>
        </div>

        {/* Vehicle specs */}
        <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-1.5">
          <span className="font-label-sm text-[10px] uppercase font-bold text-slate-500 block">
            Assigned Commercial Vehicle
          </span>
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">Truck Model:</span>
            <strong className="text-slate-900 truncate">{profile?.truck_type || profile?.truckType || '—'}</strong>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">Gross Capacity:</span>
            <strong className="text-slate-900 truncate">{profile?.truck_capacity || profile?.truckCapacity || '—'}</strong>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={onSwitchRole}
            className="w-full h-11 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 font-label-md text-[12px] uppercase font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[17px]">swap_horiz</span>
            Browse Marketplace (Shipper Mode)
          </button>
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="w-full h-10 rounded-lg border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:text-rose-700 text-slate-600 font-label-md text-[11.5px] uppercase font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[17px]">logout</span>
              Sign Out
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
