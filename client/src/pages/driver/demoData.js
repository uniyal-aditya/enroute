/**
 * demoData.js — Stitch reference demo values for the Driver Active Trip Cockpit.
 *
 * These are used ONLY when the backend has no corresponding data yet:
 * no active route published, no confirmed consignments onboard, etc.
 * They mirror the finalized Stitch design ("NH-27 Delhi ➔ Siliguri ➔ Guwahati")
 * so the demo cockpit always presents the finalized driver experience.
 *
 * When the driver has real data (published route / confirmed bookings), the real
 * values replace these everywhere — see driverData.js.
 */

// Stitch reference corridor (used when the driver has no published route)
export const DEMO_CORRIDOR = {
  originName: 'Delhi',
  destName: 'Guwahati',
  label: 'NH-27',
}

// Stitch reference trip telemetry (backend does not yet track GPS/progress)
export const DEMO_TELEMETRY = {
  startLabel: 'Started 04:00 AM',
  nextStopName: 'Siliguri',
  nextStopEtaLabel: '~6:40 PM ETA',
  finalEtaLabel: 'Wed 05:30 AM',
  nextMilestoneName: 'Siliguri Bypass',
  nextMilestoneDistance: '148 KM AWAY',
  completedKm: 1125,
  totalKm: 1940,
  percentComplete: 58,
  totalDistanceLabel: '1,940 KM',
  estTripTimeLabel: '~34 HR',
  currentSpeedLabel: '58 KM/H',
  directionLabel: 'NH-27 Eastbound',
  corridorNote: 'Purnia - Kishanganj Corridor',
}

// Stitch reference truck loading state (no backend data for loaded/free split)
export const DEMO_CAPACITY = {
  truckType: 'Tata 16-Wheeler',
  totalLabel: '8.0 Tons Total Capacity',
  loadedTons: 5.6,
  freeTons: 2.4,
  loadedPct: 70,
  freePct: 30,
}

// Stitch reference onboard shipments (used when no confirmed bookings exist)
export const DEMO_SHIPMENTS = [
  {
    id: 'demo-1',
    title: 'Industrial Machinery Parts',
    bookingRef: 'Booking #ENR-DL-GUW-8812',
    route: 'Delhi ➔ Guwahati',
    weight: '4.2 Tons',
    customer: 'Guwahati Works',
    dropLocation: 'Guwahati Works',
    cargoId: 'SL-9081',
    badge: 'IN TRANSIT',
    badgeTone: 'blue',
    icon: 'precision_manufacturing',
    iconTone: 'slate',
    footerNote: null,
    customerPhone: null,
  },
  {
    id: 'demo-2',
    title: 'Commercial Electronics',
    bookingRef: 'Booking #ENR-DL-SLG-4409',
    route: 'Delhi ➔ Siliguri',
    weight: '1.4 Tons',
    customer: 'Siliguri Depot 3',
    dropLocation: 'Siliguri Depot 3',
    cargoId: 'SL-4412',
    badge: 'NEXT DROP',
    badgeTone: 'orange',
    icon: 'devices',
    iconTone: 'orange',
    footerNote: 'Unloading window: Today ~6:40 PM',
    customerPhone: null,
  },
]

// Stitch reference route alert (no live traffic data source in the backend)
export const DEMO_ROUTE_ALERT = {
  title: '⚠ ROUTE ALERT: Heavy Rain Ahead',
  message:
    'Heavy rain reported near Siliguri bypass · Traffic slowing down · Est. delay ',
  delayLabel: '+32 min',
  alternateLabel: 'ACTIVE: VIA JALPAIGURI (+18 KM)',
  alternateNote: 'Jalpaiguri Bypass',
  alternateExtraKm: 18,
  bellToast: 'Alerts: 1 route rain slowdown on NH-27',
}

// Demo driver identity fallback (matches the seeded driver account name)
export const DEMO_DRIVER_NAME = 'Rajeshwar S.'
