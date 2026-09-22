/**
 * TrustBadge — honest, real-data trust indicators shared by both the
 * customer marketplace and the driver cockpit.
 *
 * - HaulerTrustBadge reflects the driver's REAL operations-review state
 *   (UserOut.driver_review) — never fake "government/VAHAN verified".
 * - ShipperTrustBadge reflects real, verifiable facts about a customer
 *   (OTP phone verification, account state) — deliberately neutral for
 *   members without verified signals. Drivers use it to vet shippers
 *   before accepting a load.
 */

const BASE_CLS =
  'px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border flex items-center gap-0.5 shrink-0'

export function HaulerTrustBadge({ driver }) {
  const review = driver?.driver_review
  const badge =
    review === 'APPROVED'
      ? { label: 'Enroute Verified Operator', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300', icon: 'verified' }
      : review === 'PENDING_REVIEW'
      ? { label: 'Review Pending', cls: 'bg-amber-100 text-amber-900 border-amber-300', icon: 'hourglass_top' }
      : review === 'REJECTED'
      ? { label: 'Not Approved', cls: 'bg-red-100 text-red-800 border-red-300', icon: 'gpp_bad' }
      : { label: 'Enroute Listed', cls: 'bg-slate-100 text-slate-600 border-slate-300', icon: 'local_shipping' }

  return (
    <span className={`${BASE_CLS} ${badge.cls}`}>
      <span className="material-symbols-outlined text-[13px]">{badge.icon}</span> {badge.label}
    </span>
  )
}

export function ShipperTrustBadge({ customer }) {
  // Real signals only. An OTP login marks phone_verified; everything else is
  // neutral wording — we never display unverifiable claims.
  let badge
  if (customer?.phone_verified) {
    badge = { label: 'Phone Verified', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300', icon: 'call_verified' }
  } else if (customer?.account_status && customer.account_status !== 'ACTIVE') {
    badge = { label: `Account ${customer.account_status}`, cls: 'bg-amber-100 text-amber-900 border-amber-300', icon: 'hourglass_top' }
  } else {
    badge = { label: 'Enroute Member', cls: 'bg-slate-100 text-slate-600 border-slate-300', icon: 'person' }
  }

  return (
    <span className={`${BASE_CLS} ${badge.cls}`}>
      <span className="material-symbols-outlined text-[13px]">{badge.icon}</span> {badge.label}
    </span>
  )
}

export default { HaulerTrustBadge, ShipperTrustBadge }
