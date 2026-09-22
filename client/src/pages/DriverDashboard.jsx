import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import api, { getApiError } from '../api/client'
import { useAuth } from '../context/AuthContext.jsx'
import DriverHeader from './driver/DriverHeader.jsx'
import RouteSummary from './driver/RouteSummary.jsx'
import RouteMapPanel from './driver/RouteMapPanel.jsx'
import CapacityCard from './driver/CapacityCard.jsx'
import ShipmentSection from './driver/ShipmentCard.jsx'
import RouteAlert from './driver/RouteAlert.jsx'
import DriverBottomNav from './driver/DriverBottomNav.jsx'
import { StatusModal, ShipmentModal, IssueModal } from './driver/CockpitModals.jsx'
import HandoffModal from './driver/HandoffModal.jsx'
import { useCockpitToast, ToastBanner } from './driver/CockpitToast.jsx'
import { CapacityTab, BookingsTab, ProfileTab } from './driver/DriverTabs.jsx'
import { DEMO_TELEMETRY, DEMO_ROUTE_ALERT, DEMO_SHIPMENTS } from './driver/demoData'
import {
  getActiveTrip,
  buildCorridor,
  buildCapacity,
  getOnboardShipments,
  getTotalLoadLabel,
  buildDepartureLabels,
} from './driver/driverData'

const TABS = [
  { id: 'home', label: 'HOME', icon: 'home' },
  { id: 'capacity', label: 'CAPACITY', icon: 'crop_free' },
  { id: 'bookings', label: 'BOOKINGS', icon: 'receipt_long' },
  { id: 'profile', label: 'PROFILE', icon: 'account_circle' },
]

/**
 * Driver Active Trip Cockpit.
 *
 * Responsive by design — the "mobile UI mixed into desktop" bug is fixed by
 * splitting the layouts:
 *   ≥ md : full-width dashboard — sticky top tab bar, two-column grid
 *          (route/map/capacity left, shipments/alerts right)
 *   < md : phone app shell — compact header, single column, bottom tab nav
 */
export default function DriverDashboard() {
  const { user, name, isDriver, logout } = useAuth()
  const navigate = useNavigate()

  /* ----------------------------- App state ----------------------------- */

  const [activeTab, setActiveTab] = useState('home')
  const [bellOpen, setBellOpen] = useState(false)
  const [driverNotifs, setDriverNotifs] = useState(null) // { unread_count, items }

  // API data
  const [myListings, setMyListings] = useState([])
  const [driverBookings, setDriverBookings] = useState([])
  const [loading, setLoading] = useState(true)

  // Trip status (client-side until a trip-status endpoint exists in the backend)
  const [tripStatus, setTripStatus] = useState('ON THE WAY')
  const [isMapExpanded, setIsMapExpanded] = useState(false)
  const [alternateRouteActive, setAlternateRouteActive] = useState(false)

  // Modals
  const [handoffModal, setHandoffModal] = useState(null)
  const [statusModalOpen, setStatusModalOpen] = useState(false)
  const [issueModalOpen, setIssueModalOpen] = useState(false)
  const [shipmentModalData, setShipmentModalData] = useState(null)
  const [advancingId, setAdvancingId] = useState(null)

  // Cockpit toast
  const { toast: cockpitToast, showToast } = useCockpitToast()

  /* ----------------------------- Data load ----------------------------- */

  const loadData = async () => {
    setLoading(true)
    try {
      const [listingsRes, requestsRes] = await Promise.all([
        api.get('/routes/my-listings').catch(() => ({ data: [] })),
        api.get('/bookings/driver-requests').catch(() => ({ data: [] })),
      ])
      setMyListings(Array.isArray(listingsRes.data) ? listingsRes.data : [])
      setDriverBookings(Array.isArray(requestsRes.data) ? requestsRes.data : [])
    } catch {
      setMyListings([])
      setDriverBookings([])
    } finally {
      setLoading(false)
    }
    // Driver notification feed — operations decisions on listings, etc.
    api
      .get('/notifications/mine')
      .then((res) => setDriverNotifs(res.data))
      .catch(() => setDriverNotifs({ unread_count: 0, items: [] }))
  }

  useEffect(() => {
    loadData()
  }, [])

  /* ------------------------- Booking actions (real) -------------------- */

  const handleBookingAction = async (bookingId, newStatus) => {
    try {
      await api.put(`/bookings/${bookingId}/status`, { status: newStatus })
      showToast(
        newStatus === 'CONFIRMED' ? 'Consignment request accepted!' : 'Booking request declined.',
        newStatus === 'CONFIRMED' ? 'check_circle' : 'cancel'
      )
      loadData()
    } catch (err) {
      toast.error(getApiError(err, 'Could not update booking status'))
    }
  }

  /* --------------------------- Derived data ---------------------------- */

  const driverName = name || user?.name
  const activeTrip = getActiveTrip(myListings)
  const corridor = buildCorridor(activeTrip)
  const capacity = buildCapacity(activeTrip, user)
  const confirmedBookings = driverBookings.filter(
    (b) => b.status === 'CONFIRMED' || b.status === 'IN_TRANSIT'
  )
  const pendingBookings = driverBookings.filter((b) => b.status === 'PENDING')
  const realShipments = getOnboardShipments(driverBookings)
  const shipments = realShipments.length > 0 ? realShipments : DEMO_SHIPMENTS
  const totalLoadLabel = getTotalLoadLabel(shipments)

  // Trip progress: real routes expose distance only — the backend does not yet
  // track completed distance, so the Stitch demo telemetry is used as before.
  const totalKm = activeTrip ? Number(activeTrip.distance_km) : DEMO_TELEMETRY.totalKm
  const completedKm = activeTrip
    ? Math.round((totalKm * DEMO_TELEMETRY.percentComplete) / 100)
    : DEMO_TELEMETRY.completedKm

  const departure = buildDepartureLabels(activeTrip?.departure_date)
  const headerLabel = corridor.label

  /* ------------------------- Cockpit interactions ---------------------- */

  const closeModals = () => {
    setStatusModalOpen(false)
    setIssueModalOpen(false)
    setShipmentModalData(null)
  }

  const handleStatusSelect = (statusLabel) => {
    setTripStatus(statusLabel)
    closeModals()
    showToast(`Trip status updated: ${statusLabel}`, 'satellite_alt')
  }

  // Issue types (cockpit modal) → reports API categories. Road/operational
  // issues are filed against the driver's active route so operations can see
  // them with full context.
  const ISSUE_CATEGORY_MAP = {
    'Tyre / Breakdown': 'BREAKDOWN',
    'Road Blocked': 'ROAD_BLOCKED',
    'Toll Gate Delay': 'TOLL_DELAY',
    'RTO / Checkpost': 'CHECKPOST',
  }

  const handleIssueSelect = async (issueLabel) => {
    closeModals()
    try {
      await api.post('/reports/', {
        category: ISSUE_CATEGORY_MAP[issueLabel] || 'OTHER',
        title: issueLabel,
        description: `Reported from the driver cockpit for the active route${activeTrip ? ` ${activeTrip.origin} ➔ ${activeTrip.destination}` : ''}.`,
        route_id: activeTrip?.id || undefined,
      })
      showToast(`Issue recorded — operations notified: ${issueLabel}`, 'warning')
    } catch (err) {
      showToast(getApiError(err, 'Could not record the issue'), 'warning')
    }
  }

  const handleToggleAlternateRoute = () => {
    setAlternateRouteActive((prev) => {
      const next = !prev
      if (next) {
        showToast(
          `Alternate route suggestion: via ${DEMO_ROUTE_ALERT.alternateNote} (+${DEMO_ROUTE_ALERT.alternateExtraKm} KM)`,
          'alt_route'
        )
      } else {
        showToast('Reverted to primary route', 'route')
      }
      return next
    })
  }

  const openShipmentDetails = (shipment) => setShipmentModalData(shipment)

  const handleCallCustomer = () => {
    const phone = shipmentModalData?.customerPhone
    if (phone) {
      window.open(`tel:${String(phone).replace(/[^\d+]/g, '')}`, '_self')
    } else {
      showToast('Customer contact available after booking confirmation', 'info')
    }
    closeModals()
  }

  // Parcel handoff verification: the driver enters the 6-digit code shown
  // by the shipper (pickup) or recipient (delivery) to advance a shipment.
  const handleAdvanceBooking = async (bookingId, cargoLabel = 'Consignment') => {
    if (bookingId == null) return
    const shipment = driverBookings.find((b) => b.id === bookingId)
    const isDelivery = shipment?.status === 'IN_TRANSIT'
    setHandoffModal({
      bookingId,
      cargoLabel,
      kind: isDelivery ? 'delivery' : 'pickup',
    })
  }

  const submitHandoffCode = async (bookingId, kind, code) => {
    setAdvancingId(bookingId)
    try {
      const res = await api.post(`/bookings/${bookingId}/verify-${kind}`, { code })
      const delivered = res.data?.status === 'COMPLETED'
      showToast(
        delivered
          ? 'Delivery verified — consignment complete'
          : 'Pickup code verified — transit started',
        delivered ? 'task_alt' : 'local_shipping'
      )
      setHandoffModal(null)
      setShipmentModalData(null)
      await loadData()
      // Keep the (customer) navbar bell in sync if a booking decision just read it
      window.dispatchEvent(new Event('enroute-notif-refresh'))
    } catch (err) {
      throw new Error(getApiError(err, 'Could not verify the code'))
    } finally {
      setAdvancingId(null)
    }
  }

  const handleAdvanceShipment = (shipment) =>
    handleAdvanceBooking(shipment?.bookingId, shipment?.cargoId || 'Consignment')

  const handleBellClick = () => {
    setBellOpen((v) => !v)
  }

  const handleAcceptMoreLoads = () => {
    setActiveTab('bookings')
  }

  const handleUpdateCapacity = () => {
    setActiveTab('capacity')
  }

  const handleSignOut = () => {
    logout()
    navigate('/')
  }

  /* ------------------------------- Render ------------------------------ */

  const routeSummaryCard = (
    <RouteSummary
      corridor={corridor}
      tripStatus={tripStatus}
      completedKm={completedKm}
      totalKm={totalKm}
      percentComplete={DEMO_TELEMETRY.percentComplete}
      startedLabel={departure.startedLabel}
      totalDistanceLabel={corridor.totalKmLabel}
      estTripTimeLabel={DEMO_TELEMETRY.estTripTimeLabel}
      currentSpeedLabel={DEMO_TELEMETRY.currentSpeedLabel}
    />
  )

  const routeMapCard = (
    <RouteMapPanel
      corridor={corridor}
      alternateRouteActive={alternateRouteActive}
      isExpanded={isMapExpanded}
      onToggleExpand={() => setIsMapExpanded((v) => !v)}
    />
  )

  const capacityCard = (
    <CapacityCard
      capacity={capacity}
      onAcceptMoreLoads={handleAcceptMoreLoads}
      onUpdateCapacity={handleUpdateCapacity}
    />
  )

  const shipmentCard = (
    <ShipmentSection
      shipments={shipments}
      onViewDetails={openShipmentDetails}
      onAdvance={handleAdvanceShipment}
      advancingId={advancingId}
    />
  )

  const routeAlertCard = (
    <RouteAlert
      alternateRouteActive={alternateRouteActive}
      onToggleAlternate={handleToggleAlternateRoute}
    />
  )

  const driverControls = (
    <section className="flex flex-col gap-2 pt-1">
      <button
        className="w-full h-[52px] rounded-xl bg-orange-600 hover:bg-orange-700 active:scale-98 text-white font-headline-sm text-[17px] uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all font-bold cursor-pointer"
        onClick={() => setStatusModalOpen(true)}
        type="button"
      >
        <span className="material-symbols-outlined text-[22px]">update</span>
        <span>UPDATE TRIP STATUS</span>
      </button>

      <div className="grid grid-cols-2 gap-2">
        <button
          className="h-11 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-label-md text-[12px] uppercase font-bold flex items-center justify-center gap-1.5 active:scale-98 transition-colors cursor-pointer"
          onClick={() => setIssueModalOpen(true)}
          type="button"
        >
          <span className="material-symbols-outlined text-[17px] text-amber-600">report_problem</span>
          <span>REPORT ISSUE</span>
        </button>
        <button
          className="h-11 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-label-md text-[12px] uppercase font-bold flex items-center justify-center gap-1.5 active:scale-98 transition-colors cursor-pointer"
          onClick={() => showToast('Connecting to driver support line...', 'support_agent')}
          type="button"
        >
          <span className="material-symbols-outlined text-[17px] text-emerald-600">support_agent</span>
          <span>CALL SUPPORT</span>
        </button>
      </div>
    </section>
  )

  return (
    <div className="min-h-screen bg-[#f8fafc] font-body-md text-on-surface antialiased selection:bg-orange-100 selection:text-orange-900 pb-24 md:pb-10">
      <DriverHeader
        name={driverName}
        corridorLabel={headerLabel}
        onBellClick={handleBellClick}
        unreadCount={driverNotifs?.unread_count || 0}
        onSignOut={handleSignOut}
      />

      {/* Notifications dropdown — operations decisions on listings, etc. */}
      {bellOpen && driverNotifs && (
        <div className="fixed top-16 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between">
            <span className="font-label-md text-[11px] uppercase font-bold text-slate-700 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">notifications_active</span>
              Notifications
            </span>
            {driverNotifs.unread_count > 0 && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await api.post('/notifications/mark-read', {})
                    setDriverNotifs(res.data)
                  } catch {
                    /* non-fatal */
                  }
                }}
                className="font-label-sm text-[10px] uppercase font-bold text-orange-700 hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {driverNotifs.items.length === 0 && (
              <p className="px-3.5 py-6 text-center font-body-md text-[12px] text-slate-500">
                No notifications yet — booking requests, listing decisions and report updates appear here.
              </p>
            )}
            {driverNotifs.items.slice(0, 10).map((n) => (
              <div key={n.id} className={`px-3.5 py-2.5 ${n.is_read ? '' : 'bg-orange-50/60'}`}>
                <div className="flex items-start gap-2">
                  <span
                    className={`material-symbols-outlined text-[16px] mt-0.5 ${
                      n.type === 'LISTING_STATUS'
                        ? n.title.includes('live')
                          ? 'text-emerald-600'
                          : n.title.includes('rejected')
                          ? 'text-rose-600'
                          : 'text-amber-600'
                        : n.type === 'BOOKING_REQUEST'
                        ? 'text-orange-600'
                        : n.type === 'REPORT_STATUS'
                        ? 'text-rose-600'
                        : 'text-slate-400'
                    }`}
                  >
                    {
                      n.type === 'LISTING_STATUS'
                        ? 'storefront'
                        : n.type === 'BOOKING_REQUEST'
                        ? 'inbox'
                        : n.type === 'REPORT_STATUS'
                        ? 'gavel'
                        : n.type === 'BOOKING_STATUS'
                        ? 'receipt_long'
                        : 'notifications'
                    }
                  </span>
                  <div className="min-w-0">
                    <p className="font-label-md text-[12px] font-bold text-slate-900 leading-snug">{n.title}</p>
                    {n.body && <p className="font-body-md text-[11px] text-slate-600 mt-0.5">{n.body}</p>}
                    <span className="font-code-telemetry text-[9.5px] text-slate-400">
                      {n.created_at ? new Date(n.created_at).toLocaleString() : ''}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Desktop top tab bar (hidden on mobile — bottom nav instead) */}
      <div className="hidden md:block sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 flex items-center gap-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-1.5 px-4 h-12 font-label-md text-[12px] uppercase font-bold tracking-wide border-b-2 transition-colors ${
                activeTab === t.id
                  ? 'border-orange-600 text-orange-700'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">{t.icon}</span>
              {t.label}
              {t.id === 'bookings' && driverBookings.length > 0 && (
                <span className="ml-1 px-1.5 py-0.5 rounded-full bg-orange-100 text-orange-700 text-[10px] font-code-telemetry">
                  {driverBookings.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* MAIN COCKPIT BODY — single column on mobile, dashboard grid on desktop */}
      <main className="px-4 pt-3 flex flex-col gap-3.5 max-w-md mx-auto md:max-w-6xl md:px-6 md:pt-5">
        {activeTab === 'home' && (
          <div className="md:grid md:grid-cols-5 md:gap-5 md:items-start space-y-3.5 md:space-y-0">
            {/* Left column: route + map + capacity */}
            <div className="md:col-span-3 flex flex-col gap-3.5">
              {routeSummaryCard}
              {routeMapCard}
              {capacityCard}
            </div>
            {/* Right column: shipments + alerts + CTAs */}
            <div className="md:col-span-2 flex flex-col gap-3.5">
              {shipmentCard}
              {routeAlertCard}
              {driverControls}
            </div>
          </div>
        )}

        {activeTab === 'capacity' && <CapacityTab myListings={myListings} onCreated={loadData} />}

        {activeTab === 'bookings' && (
          <BookingsTab
            driverBookings={driverBookings}
            pendingBookings={pendingBookings}
            confirmedBookings={confirmedBookings}
            onBookingAction={handleBookingAction}
            onAdvanceBooking={handleAdvanceBooking}
            advancingId={advancingId}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileTab
            name={driverName}
            profile={user}
            onSwitchRole={() => navigate('/')}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      {/* Mobile bottom nav (desktop uses the top tab bar) */}
      <div className="md:hidden">
        <DriverBottomNav activeTab={activeTab} onTabChange={setActiveTab} bookingsCount={driverBookings.length} />
      </div>

      {/* MODALS */}
      <StatusModal
        open={statusModalOpen}
        currentStatus={tripStatus}
        onClose={closeModals}
        onSelect={handleStatusSelect}
      />
      <ShipmentModal
        shipment={shipmentModalData}
        onClose={closeModals}
        onCallCustomer={handleCallCustomer}
        onAdvance={() => handleAdvanceShipment(shipmentModalData)}
        advancing={advancingId === shipmentModalData?.bookingId}
      />
      <IssueModal
        open={issueModalOpen}
        onClose={closeModals}
        onSelect={handleIssueSelect}
      />
      <HandoffModal
        data={handoffModal}
        onClose={() => setHandoffModal(null)}
        onSubmit={submitHandoffCode}
        busy={advancingId != null}
      />

      <ToastBanner toast={cockpitToast} />
    </div>
  )
}
