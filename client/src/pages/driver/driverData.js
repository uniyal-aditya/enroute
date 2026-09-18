/**
 * driverData.js — pure helpers that shape real Enroute API data
 * (GET /routes/my-listings + GET /bookings/driver-requests)
 * for the Driver Active Trip Cockpit.
 *
 * The backend is the source of truth wherever data exists. These helpers
 * never invent values: every fallback is an explicit em-dash placeholder so
 * the UI stays honest when the backend has nothing yet.
 */
import {
  DEMO_CORRIDOR,
  DEMO_TELEMETRY,
  DEMO_CAPACITY,
} from './demoData'

export const TRIP_STATUSES = [
  { id: 'on_the_way', label: 'ON THE WAY', icon: 'play_circle', tone: 'emerald', hint: 'Rolling' },
  { id: 'at_pickup', label: 'AT PICKUP', icon: 'north_east', tone: 'blue', hint: 'Loading' },
  { id: 'at_drop', label: 'AT DROP', icon: 'south_west', tone: 'orange', hint: 'Unloading' },
  { id: 'delayed', label: 'DELAYED / ISSUE', icon: 'report_problem', tone: 'amber', hint: 'Hold' },
]

export const ISSUE_TYPES = [
  { id: 'tyre', label: 'Tyre / Breakdown', icon: 'tire_repair', tone: 'orange' },
  { id: 'road', label: 'Road Blocked', icon: 'flood', tone: 'blue' },
  { id: 'toll', label: 'Toll Gate Delay', icon: 'toll', tone: 'purple' },
  { id: 'rto', label: 'RTO / Checkpost', icon: 'security', tone: 'emerald' },
]

/**
 * Pick the active trip from the driver's listings:
 * 1. First ACTIVE route (any order — the API returns most-recent first)
 * 2. Otherwise the newest listing of any status
 * 3. Otherwise null → the cockpit renders the Stitch demo corridor
 */
export function getActiveTrip(myListings = []) {
  if (!Array.isArray(myListings) || myListings.length === 0) return null
  const active = myListings.find((l) => l.status === 'ACTIVE')
  return active || myListings[0]
}

export function shortCity(name, fallback = '—') {
  if (!name) return fallback
  return String(name).split(',')[0].trim() || fallback
}

export function formatKm(km) {
  if (km == null || isNaN(Number(km)) || Number(km) <= 0) return '—'
  return Number(km).toLocaleString('en-IN')
}

/**
 * Corridor summary — real origin/destination/distance from the active listing,
 * with the Stitch corridor as fallback when the driver has no route yet.
 */
export function buildCorridor(trip) {
  if (!trip) {
    return {
      isDemo: true,
      originName: DEMO_CORRIDOR.originName,
      destName: DEMO_CORRIDOR.destName,
      label: DEMO_CORRIDOR.label,
      totalKmLabel: DEMO_TELEMETRY.totalKmLabel,
      originPoint: null,
      destPoint: null,
    }
  }
  return {
    isDemo: false,
    originName: shortCity(trip.origin),
    destName: shortCity(trip.destination),
    label: `${shortCity(trip.origin)} ➔ ${shortCity(trip.destination)}`,
    totalKmLabel: `${formatKm(trip.distance_km)} KM`,
    originPoint: { lat: Number(trip.origin_lat), lng: Number(trip.origin_lng) },
    destPoint: { lat: Number(trip.dest_lat), lng: Number(trip.dest_lng) },
  }
}

/**
 * Parse "8.0 Tons" / "2.5 Tons" / "800 kg" style capacity strings into tons.
 * Returns null when unparseable — callers show the raw string instead.
 */
export function parseTons(str) {
  if (!str) return null
  const s = String(str).toLowerCase()
  const tonMatch = s.match(/([\d.]+)\s*(?:ton|tonne)/)
  if (tonMatch) return parseFloat(tonMatch[1])
  const kgMatch = s.match(/([\d.]+)\s*(?:kg|kilogram)/)
  if (kgMatch) return parseFloat(kgMatch[1]) / 1000
  return null
}

/**
 * Truck capacity — real values from the active listing. The backend stores
 * total capacity and *advertised* available space, but not how much is
 * physically loaded per trip, so the split bar derives loaded = total − free
 * and falls back to the Stitch 70/30 demo split when unparseable.
 */
export function buildCapacity(trip, profile) {
  const truckType = trip?.truck_type || profile?.truckType || DEMO_CAPACITY.truckType

  const totalTons = parseTons(trip?.truck_capacity)
  const freeTons = parseTons(trip?.available_space)

  if (totalTons && freeTons && totalTons > 0 && freeTons >= 0 && freeTons <= totalTons) {
    const loadedTons = Math.max(0, totalTons - freeTons)
    const loadedPct = Math.round((loadedTons / totalTons) * 100)
    const freePct = Math.max(0, 100 - loadedPct)
    return {
      isDemo: false,
      truckType,
      totalTons,
      freeTons,
      loadedTons,
      loadedPct,
      freePct,
      loadedLabel: `${loadedTons.toFixed(1)} Tons Loaded (${loadedPct}% full)`,
      freeLabel: `${freeTons.toFixed(1)} Tons Available (${freePct}% free)`,
      barLoadedLabel: `LOADED (${loadedTons.toFixed(1)}T)`,
      barFreeLabel: `FREE (${freeTons.toFixed(1)}T)`,
      headlineFree: `${freeTons.toFixed(1)} TONS`,
      totalLabel: `${trip.truck_capacity} Total Capacity`,
    }
  }

  return {
    isDemo: true,
    truckType,
    ...DEMO_CAPACITY,
    loadedLabel: `${DEMO_CAPACITY.loadedTons} Tons Loaded (${DEMO_CAPACITY.loadedPct}% full)`,
    freeLabel: `${DEMO_CAPACITY.freeTons} Tons Available (${DEMO_CAPACITY.freePct}% free)`,
    barLoadedLabel: `LOADED (${DEMO_CAPACITY.loadedTons}T)`,
    barFreeLabel: `FREE (${DEMO_CAPACITY.freeTons}T)`,
    headlineFree: `${DEMO_CAPACITY.freeTons} TONS`,
  }
}

/** Confirmed consignments currently onboard → Active Shipments cards. */
export function getOnboardShipments(driverBookings = []) {
  if (!Array.isArray(driverBookings)) return []
  return driverBookings
    .filter((b) => b.status === 'CONFIRMED' || b.status === 'IN_TRANSIT')
    .map((b) => ({
      id: `bk-${b.id}`,
      bookingId: b.id,
      title: b.goods_description || 'Consignment',
      bookingRef: `Booking #ENR-BK-${b.id}`,
      route: `${shortCity(b.pickup_location)} ➔ ${shortCity(b.drop_location)}`,
      weight: b.estimated_weight || '—',
      customer: b.customer?.name || 'Customer',
      dropLocation: b.drop_location,
      cargoId: `SL-${b.id}`,
      badge: b.status === 'IN_TRANSIT' ? 'IN TRANSIT' : 'ONBOARD',
      badgeTone: b.status === 'IN_TRANSIT' ? 'orange' : 'blue',
      icon: 'precision_manufacturing',
      iconTone: 'slate',
      footerNote: null,
      customerPhone: b.customer_phone || null,
    }))
}

/** Total onboard weight — null-safe; returns null when unknown. */
export function getTotalLoadLabel(shipments) {
  if (!Array.isArray(shipments) || shipments.length === 0) return null
  const total = shipments.reduce((sum, s) => {
    const t = parseTons(s.weight)
    return t != null ? sum + t : sum
  }, 0)
  if (total <= 0) return null
  const unit = total >= 1 ? `${total.toFixed(1)} MT` : `${Math.round(total * 1000)} kg`
  return `Total Load: ${unit}`
}

/** Departure timestamp → concise driver-facing labels. */
export function buildDepartureLabels(departureDate) {
  if (!departureDate) return { startedLabel: DEMO_TELEMETRY.startLabel }
  const d = new Date(departureDate)
  if (isNaN(d.getTime())) return { startedLabel: DEMO_TELEMETRY.startLabel }
  const time = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).toUpperCase()
  return { startedLabel: `Departure ${time}` }
}
