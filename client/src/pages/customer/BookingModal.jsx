/**
 * BookingModal — Stitch "Confirm Freight Capacity Booking" modal.
 *
 * Review state collects the real booking fields the API expects
 * (pickup, drop, goods, weight) and POSTs to /bookings/. Success state
 * mirrors the Stitch contact-unlock card: phone/WhatsApp only when the
 * booking is confirmed; otherwise "contact protected" messaging.
 */
import { useState } from 'react'
import toast from 'react-hot-toast'
import api, { getApiError } from '../../api/client'
import { whatsappLink, phoneCallLink } from '../../utils/format.jsx'
import { estimateFare } from './marketplaceData'

export default function BookingModal({ listing, open, onClose, onBooked }) {
  const [form, setForm] = useState({
    pickup_location: '',
    drop_location: '',
    goods_description: '',
    estimated_weight: '',
  })
  const [cargoDeclared, setCargoDeclared] = useState(false)
  const [cargoProofRef, setCargoProofRef] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [confirmedBooking, setConfirmedBooking] = useState(null)

  if (!open || !listing) return null

  const driverPhone = listing.contact_phone || listing.driver?.phone || ''
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const fare = estimateFare(listing)
  const isValid =
    form.pickup_location &&
    form.drop_location &&
    form.goods_description &&
    form.estimated_weight &&
    cargoDeclared

  const submit = async () => {
    setSubmitting(true)
    try {
      const res = await api.post('/bookings/', {
        route_id: listing.id,
        ...form,
        cargo_declared: cargoDeclared,
        cargo_proof_ref: cargoProofRef.trim() || undefined,
      })
      setConfirmedBooking(res.data)
      toast.success('Booking request sent to driver!')
      onBooked?.()
    } catch (err) {
      toast.error(getApiError(err, 'Could not submit booking request'))
    } finally {
      setSubmitting(false)
    }
  }

  const inputCls =
    'w-full h-11 px-3 rounded-lg bg-surface-container-low border border-outline-variant/40 text-[13px] text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none'
  const labelCls = 'font-label-sm text-[10px] uppercase text-on-surface-variant font-bold block mb-1'

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/65 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-surface-container-lowest rounded-t-2xl sm:rounded-xl max-w-lg w-full p-5 shadow-2xl border border-outline-variant/40 flex flex-col gap-3 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-outline-variant/40 pb-3">
          <div>
            <span className="font-headline-md text-[20px] uppercase text-on-surface font-bold tracking-tight">
              Confirm Freight Capacity Booking
            </span>
            <p className="font-body-sm text-[12px] text-on-surface-variant">
              Direct reservation on the Enroute marketplace
            </p>
          </div>
          <button
            className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
            onClick={onClose}
            type="button"
          >
            <span className="material-symbols-outlined text-[22px]">close</span>
          </button>
        </div>

        {!confirmedBooking ? (
          <>
            {/* Hauler summary */}
            <div className="p-3 bg-surface-container-low rounded-lg border border-outline-variant/30 flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-primary text-on-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]">local_shipping</span>
                </div>
                <div className="min-w-0">
                  <h4 className="font-headline-sm text-[16px] uppercase font-bold text-on-surface leading-tight truncate">
                    {listing.driver?.name || 'Verified Hauler'}
                  </h4>
                  <span className="font-code-telemetry text-[11px] text-on-surface-variant block truncate">
                    {listing.truck_type} · Spare: {listing.available_space}
                  </span>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-bold uppercase font-label-sm border border-emerald-200 shrink-0">
                Listed Operator
              </span>
            </div>

            {/* Real booking fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="sm:col-span-2">
                <label className={labelCls}>Pickup Address / Hub *</label>
                <input required maxLength={200} className={inputCls} placeholder="e.g. Patel Nagar Wholesale Hub" value={form.pickup_location} onChange={set('pickup_location')} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Drop-off Address / Warehouse *</label>
                <input required maxLength={200} className={inputCls} placeholder="e.g. Okhla Phase 3 Warehouse" value={form.drop_location} onChange={set('drop_location')} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Cargo / Goods Description *</label>
                <input required maxLength={500} className={inputCls} placeholder="e.g. 4 cartons of packaged electronics (fragile)" value={form.goods_description} onChange={set('goods_description')} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Estimated Weight / Quantity *</label>
                <input required maxLength={50} className={inputCls} placeholder="e.g. ~80 kg / 2 cartons" value={form.estimated_weight} onChange={set('estimated_weight')} />
              </div>
            </div>

            {/* Fare estimate (real rate × real distance) */}
            <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant/30 flex flex-col gap-1.5 text-[13px]">
              <div className="flex justify-between text-on-surface-variant">
                <span>Per-km rate:</span>
                <span className="font-mono text-on-surface">₹{Number(listing.rate_per_km).toLocaleString('en-IN')}/km</span>
              </div>
              <div className="flex justify-between text-on-surface-variant">
                <span>Corridor distance:</span>
                <span className="font-mono text-on-surface">{Number(listing.distance_km).toLocaleString('en-IN')} km</span>
              </div>
              {fare != null && (
                <div className="border-t border-outline-variant/40 pt-2 flex justify-between items-baseline">
                  <span className="font-headline-sm text-[17px] uppercase font-bold text-on-surface">Estimated Fare</span>
                  <span className="font-headline-md text-[20px] font-bold text-primary">
                    ₹{fare.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              {listing.flat_rate != null && (
                <p className="text-[11px] text-slate-500">
                  Full-deck flat rate available: ₹{Number(listing.flat_rate).toLocaleString('en-IN')}
                </p>
              )}
            </div>

            {/* Lawful-cargo declaration (required — mirrors the driver's listing attestation) */}
            <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant/40">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5 w-4 h-4 accent-[#0051d5] cursor-pointer"
                  checked={cargoDeclared}
                  onChange={(e) => setCargoDeclared(e.target.checked)}
                />
                <span className="text-[12px] leading-snug text-on-surface">
                  <strong className="font-bold">Cargo declaration (required):</strong> I declare that the goods in
                  this request are lawful, properly documented, and that I hold valid paperwork for their transport.
                  The driver sees this declaration <em>before</em> accepting, and a false declaration can lead to
                  account suspension.
                </span>
              </label>
              <input
                className={`${inputCls} mt-2`}
                maxLength={120}
                placeholder="Document ref (optional) — e.g. e-way bill / invoice no."
                value={cargoProofRef}
                onChange={(e) => setCargoProofRef(e.target.value)}
              />
              <p className="text-[11px] text-on-surface-variant mt-1">
                Shown to the driver reviewing your request and to Enroute operations only.
              </p>
            </div>

            {/* Honest note */}
            <div className="p-2.5 rounded bg-amber-50 border border-amber-200 text-amber-900 text-[12px] flex items-start gap-2">
              <span className="material-symbols-outlined text-amber-700 text-[18px] shrink-0">shield</span>
              <span>
                No payment is charged now. The driver reviews your request; direct contact unlocks when they confirm.
              </span>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                className="px-4 py-2 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-md text-[12px] uppercase font-bold transition-colors cursor-pointer"
                onClick={onClose}
                type="button"
              >
                Cancel
              </button>
              <button
                className="px-5 py-2.5 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-headline-sm text-[15px] uppercase tracking-wider font-bold shadow-sm transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                onClick={submit}
                type="button"
                disabled={submitting || !isValid}
              >
                <span className="material-symbols-outlined text-[18px]">task_alt</span>
                {submitting ? 'Sending…' : 'Confirm Booking Request'}
              </button>
            </div>
          </>
        ) : (
          /* Success state — Stitch contact-unlock presentation */
          <>
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-center flex flex-col items-center gap-2">
              <div className="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                <span className="material-symbols-outlined text-[28px]">verified</span>
              </div>
              <h4 className="font-headline-md text-[20px] uppercase font-bold text-emerald-950">
                Request Sent to Driver
              </h4>
              <p className="font-body-sm text-[13px] text-emerald-800">
                Consignment Note <strong className="font-mono">ENR-BK-{confirmedBooking.id}</strong> created. The
                driver reviews it in their cockpit.
              </p>
            </div>

            {confirmedBooking.status === 'CONFIRMED' ? (
              <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label-sm text-[11px] uppercase font-bold text-emerald-700 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[16px]">lock_open</span> Driver Line Unlocked
                  </span>
                  <span className="font-code-telemetry text-[11px] text-on-surface font-bold">{driverPhone}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <a
                    className="p-2.5 rounded-lg bg-emerald-600 text-white font-label-md text-[12px] uppercase font-bold flex items-center justify-center gap-1.5"
                    href={whatsappLink(
                      driverPhone,
                      `Hello ${listing.driver?.name}, I have a confirmed Enroute booking for ${listing.origin} ➔ ${listing.destination}.`
                    )}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <span className="material-symbols-outlined text-[18px]">chat</span> WhatsApp Driver
                  </a>
                  <a
                    className="p-2.5 rounded-lg bg-orange-600 text-white font-label-md text-[12px] uppercase font-bold flex items-center justify-center gap-1.5"
                    href={phoneCallLink(driverPhone)}
                  >
                    <span className="material-symbols-outlined text-[18px]">call</span> Call Driver Cab
                  </a>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30 flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-label-sm text-[11px] uppercase font-bold text-on-surface-variant flex items-center gap-1">
                    <span className="material-symbols-outlined text-[16px]">lock</span> Contact Protected
                  </span>
                  <span className="font-code-telemetry text-[11px] text-on-surface font-bold uppercase">
                    {confirmedBooking.status}
                  </span>
                </div>
                <p className="font-body-sm text-[12px] text-on-surface-variant">
                  The driver's direct line unlocks when they confirm your request — then you coordinate pickup and
                  dock timing directly.
                </p>
                <div className="flex justify-end">
                  <button
                    className="px-5 py-2 rounded-lg bg-surface-container text-on-surface font-label-md text-[12px] uppercase font-bold hover:bg-surface-container-high cursor-pointer"
                    onClick={onClose}
                    type="button"
                  >
                    Done &amp; Return to Feed
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
