/**
 * HaulerCard — Stitch "verified available trucks" card, wired to real
 * route-listing data. Unsupported Stitch claims (VAHAN/govt verification,
 * "guaranteed fare", fixed savings, nil-damage SLAs) are replaced with
 * neutral Enroute wording per project policy.
 *
 * Security UX: the driver badge reflects the REAL operations-review state
 * (driver.driver_review), the lifecycle strip highlights the customer's
 * actual booking stage, and a Report action files to POST /api/reports/.
 */
import { useState } from 'react'
import { formatDateTime } from '../../utils/format.jsx'
import { HaulerTrustBadge } from '../../components/TrustBadge.jsx'
import ReportModal from '../../components/ReportModal.jsx'
import { etaLabel, shortEta } from './marketplaceData'

/** Booking lifecycle stages and which API states count as "reached". */
const LIFECYCLE_STAGES = [
  { label: '1. REQUEST', upTo: ['PENDING', 'CONFIRMED', 'IN_TRANSIT', 'COMPLETED'] },
  { label: '2. REVIEW', upTo: ['CONFIRMED', 'IN_TRANSIT', 'COMPLETED'] },
  { label: '3. CONFIRM', upTo: ['CONFIRMED', 'IN_TRANSIT', 'COMPLETED'] },
  { label: '4. PICKUP', upTo: ['IN_TRANSIT', 'COMPLETED'] },
  { label: '5. TRANSIT', upTo: ['IN_TRANSIT', 'COMPLETED'] },
  { label: '6. DELIVERED', upTo: ['COMPLETED'] },
]

export default function HaulerCard({ listing, isSelected, onSelect, onBook, bookingState }) {
  const driverName = listing.driver?.name || 'Verified Hauler'
  const initial = driverName.charAt(0).toUpperCase()
  const [reportOpen, setReportOpen] = useState(false)

  // Real driver-review state from the embedded driver object (UserOut),
  // rendered by the shared honest-badge component.
  const reviewBadgeEl = <HaulerTrustBadge driver={listing.driver} />

  return (
    <article
      className={`bg-surface-container-lowest rounded-xl p-3 shadow-sm transition-all hover:shadow-md cursor-pointer ${
        isSelected ? 'border-2 border-primary' : 'border border-outline-variant/40'
      }`}
      onClick={onSelect}
    >
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <div className="w-14 h-14 rounded-lg bg-surface-container text-on-surface flex items-center justify-center font-headline-sm text-[22px] font-bold border border-outline-variant/30">
              {initial}
            </div>
            <span className="absolute -bottom-1 -right-1 bg-tertiary text-on-tertiary p-0.5 rounded-full border-2 border-white flex items-center justify-center shadow-xs">
              <span className="material-symbols-outlined text-[12px]">check</span>
            </span>
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-headline-sm text-[20px] uppercase text-on-surface font-bold truncate">
                {driverName}
              </h3>
              {reviewBadgeEl}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-body-sm text-[12px] text-on-surface-variant">
              <span>{formatDateTime(listing.departure_date)}</span>
              <span>•</span>
              <span>{etaLabel(listing.departure_date)}</span>
            </div>
          </div>
        </div>
        <span className="font-label-sm text-[11px] text-tertiary uppercase font-bold flex items-center gap-1 shrink-0">
          <span className="w-2 h-2 rounded-full bg-tertiary animate-pulse"></span> Listed on Corridor
        </span>
      </div>

      {/* 3-up spec grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 p-2 bg-surface-container-low rounded-lg border border-outline-variant/20 mt-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded bg-surface-container-lowest flex items-center justify-center shrink-0 text-primary border border-outline-variant/20">
            <span className="material-symbols-outlined text-[20px]">local_shipping</span>
          </div>
          <div className="min-w-0">
            <span className="font-label-sm text-[11px] uppercase text-on-surface-variant block font-semibold">Vehicle Model</span>
            <span className="font-body-md text-[13px] text-on-surface font-bold truncate block">{listing.truck_type}</span>
            <span className="font-code-telemetry text-[11px] text-on-surface-variant block truncate">{listing.truck_capacity} Gross</span>
          </div>
        </div>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded bg-surface-container-lowest flex items-center justify-center shrink-0 text-secondary border border-outline-variant/20">
            <span className="material-symbols-outlined text-[20px]">inventory_2</span>
          </div>
          <div className="min-w-0">
            <span className="font-label-sm text-[11px] uppercase text-on-surface-variant block font-semibold">Deck Capacity</span>
            <span className="font-body-md text-[13px] text-primary font-bold truncate block">{listing.available_space}</span>
            <span className="font-label-sm text-[11px] text-tertiary block font-bold">Spare Space Advertised</span>
          </div>
        </div>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded bg-surface-container-lowest flex items-center justify-center shrink-0 text-on-surface border border-outline-variant/20">
            <span className="material-symbols-outlined text-[20px]">schedule</span>
          </div>
          <div className="min-w-0">
            <span className="font-label-sm text-[11px] uppercase text-on-surface-variant block font-semibold">Estimated Transit</span>
            <span className="font-body-md text-[13px] text-on-surface font-bold truncate block">{etaLabel(listing.departure_date)}</span>
            <span className="font-code-telemetry text-[11px] text-on-surface-variant block font-medium truncate">{shortEta(listing.departure_date)}</span>
          </div>
        </div>
      </div>

      {/* Route strip */}
      <div className="flex items-center justify-between text-[13px] font-semibold text-on-surface pt-2.5 gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="material-symbols-outlined text-[16px] text-primary shrink-0">trip_origin</span>
          <span className="truncate">{listing.origin}</span>
        </div>
        <div className="flex-1 mx-1 border-b-2 border-dashed border-outline-variant relative min-w-[60px]">
          <span className="absolute left-1/2 -top-2.5 -translate-x-1/2 bg-surface-container-lowest px-2 font-code-telemetry text-[11px] text-on-surface-variant font-bold whitespace-nowrap">
            {Number(listing.distance_km).toLocaleString('en-IN')} KM
          </span>
        </div>
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="material-symbols-outlined text-[16px] text-secondary shrink-0">location_on</span>
          <span className="truncate">{listing.destination}</span>
        </div>
      </div>

      {/* Booking lifecycle strip — highlights the customer's REAL stage */}
      <div className="pt-2">
        <div className="flex items-center justify-between text-[11px] font-label-sm text-on-surface-variant uppercase font-bold pb-1">
          <span>Booking Lifecycle</span>
          {bookingState ? (
            <span
              className={`font-bold ${
                bookingState === 'REJECTED' || bookingState === 'CANCELLED'
                  ? 'text-error'
                  : bookingState === 'COMPLETED'
                  ? 'text-tertiary'
                  : 'text-secondary'
              }`}
            >
              Your request: {bookingState.replace('_', ' ')}
            </span>
          ) : (
            <span className="text-tertiary font-bold">Direct Consignment Sync</span>
          )}
        </div>
        <div className="grid grid-cols-6 gap-1 text-center font-label-sm text-[11px]">
          {LIFECYCLE_STAGES.map((stage, i) => {
            const reached = bookingState ? stage.upTo.includes(bookingState) : i === 0
            return (
              <div
                key={stage.label}
                className={`p-1 rounded ${
                  reached
                    ? i === 0
                      ? 'bg-secondary text-on-secondary font-bold'
                      : 'bg-tertiary text-on-tertiary font-bold'
                    : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                {stage.label}
              </div>
            )
          })}
        </div>
        {bookingState === 'PENDING' && (
          <p className="font-body-sm text-[11px] text-secondary mt-1.5 flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]">hourglass_top</span>
            Waiting for the driver to review your request — contact unlocks on confirmation.
          </p>
        )}
      </div>

      {/* Honest legality signals — real recorded actions, never fake claims:
          the driver's declaration timestamp + operations' recorded proof review */}
      {listing.cargo_declared_at && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border bg-surface-container text-on-surface-variant border-outline-variant/40">
            <span className="material-symbols-outlined text-[13px]">fact_check</span>
            Legality declaration on file
          </span>
          {listing.proof_verified_at && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border bg-emerald-50 text-emerald-700 border-emerald-200">
              <span className="material-symbols-outlined text-[13px]">verified</span>
              Proof reviewed by operations
            </span>
          )}
        </div>
      )}

      {/* Price & CTA footer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-outline-variant/40 mt-1">
        <div className="flex flex-col min-w-0">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="font-headline-lg text-[28px] text-on-surface font-bold tracking-tight">
              ₹{Number(listing.rate_per_km).toLocaleString('en-IN')}
            </span>
            <span className="font-label-sm text-[11px] text-on-surface-variant uppercase font-semibold">/ km</span>
            {listing.flat_rate != null && (
              <span className="font-code-telemetry text-[11px] text-on-surface-variant">
                · flat ₹{Number(listing.flat_rate).toLocaleString('en-IN')} full deck
              </span>
            )}
          </div>
          <span className="font-body-sm text-[12px] text-on-surface-variant truncate">
            Contact unlocks on driver confirmation · No payment now
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setReportOpen(true)
            }}
            title="Report a problem with this driver or listing"
            className="h-10 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-low text-on-surface-variant hover:text-error hover:border-error/50 font-label-md text-[11.5px] uppercase font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <span className="material-symbols-outlined text-[17px]">flag</span>
            <span className="hidden sm:inline">Report</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onBook(listing)
            }}
            className="px-4 py-2 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-headline-sm text-[15px] uppercase tracking-wider flex items-center gap-1.5 shadow-sm active:scale-[0.98] transition-all font-bold cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">check_circle</span> Book Capacity
          </button>
        </div>
      </div>

      {reportOpen && (
        <ReportModal
          targetName={listing.driver?.name || 'driver'}
          contextLine={`${listing.origin.split(',')[0]} → ${listing.destination.split(',')[0]}`}
          reportedUserId={listing.driver_id}
          routeId={listing.id}
          onClose={() => setReportOpen(false)}
          onReported={() => setReportOpen(false)}
        />
      )}
    </article>
  )
}
