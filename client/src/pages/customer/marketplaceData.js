/**
 * marketplaceData.js — shared helpers for the customer marketplace page.
 * Pure functions; no invented data — everything derives from real API fields.
 */

/** Human "departs in N days" label from a real departure timestamp.
 *  Past departures read "Departure Passed" — never clamped to "Today". */
export function etaLabel(departureDate) {
  if (!departureDate) return 'Scheduled'
  const d = new Date(departureDate)
  if (isNaN(d.getTime())) return 'Scheduled'
  const days = Math.ceil((d.getTime() - Date.now()) / 86400000)
  if (days < 0) return 'Departure Passed'
  if (days === 0) return 'Departs Today'
  return `Departs in ${days} day${days === 1 ? '' : 's'}`
}

/** Short weekday/time label, e.g. "THU, 04:30 AM". */
export function shortEta(departureDate) {
  if (!departureDate) return '—'
  const d = new Date(departureDate)
  if (isNaN(d.getTime())) return '—'
  return d
    .toLocaleString('en-IN', { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: true })
    .toUpperCase()
}

export const SORTS = [
  { id: 'best', label: 'Best Match' },
  { id: 'eta', label: 'Fastest ETA' },
  { id: 'price', label: 'Lowest Rate' },
]

/** Sort listings by the selected strategy (returns a new array). */
export function sortListings(listings, sortId) {
  const list = [...listings]
  if (sortId === 'eta') {
    return list.sort(
      (a, b) => new Date(a.departure_date).getTime() - new Date(b.departure_date).getTime()
    )
  }
  if (sortId === 'price') {
    return list.sort((a, b) => Number(a.rate_per_km) - Number(b.rate_per_km))
  }
  return list // 'best' = backend relevance order
}

/** Estimated corridor fare from real rate × distance (informational only). */
export function estimateFare(listing) {
  if (!listing) return null
  const perKm = Number(listing.rate_per_km) || 0
  const km = Number(listing.distance_km) || 0
  if (perKm <= 0 || km <= 0) return null
  return Math.round(perKm * km)
}
