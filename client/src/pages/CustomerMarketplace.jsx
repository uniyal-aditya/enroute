/**
 * Customer marketplace (Stitch: "Shared Freight & City Capacity Exchange").
 *
 * Layout faithful to the Stitch design: search hero + delay banner,
 * left corridor radar map, right verified-hauler feed with sort tabs,
 * booking modal wired to the real POST /bookings/ endpoint.
 * Unsupported claims (ULIP/VAHAN/AIS-140/escrow/guaranteed fares) are
 * replaced with neutral wording per project policy.
 */
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import api from '../api/client'
import { useAuth } from '../context/AuthContext.jsx'
import SearchHero from './customer/SearchHero.jsx'
import CorridorRadar from './customer/CorridorRadar.jsx'
import HaulerCard from './customer/HaulerCard.jsx'
import BookingModal from './customer/BookingModal.jsx'
import { SORTS, sortListings } from './customer/marketplaceData'

export default function CustomerMarketplace() {
  const { isCustomer } = useAuth()
  const [searchParams] = useSearchParams()
  const [listings, setListings] = useState([])
  const [myBookings, setMyBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState(null)
  const [sortId, setSortId] = useState('best')
  const [bookingListing, setBookingListing] = useState(null)

  const originFilter = searchParams.get('origin') || ''
  const destFilter = searchParams.get('destination') || ''
  const truckTypeFilter = searchParams.get('truck_type') || ''

  const loadListings = () => {
    setLoading(true)
    const params = {}
    if (originFilter) params.origin = originFilter
    if (destFilter) params.destination = destFilter
    if (truckTypeFilter) params.truck_type = truckTypeFilter
    api
      .get('/routes/', { params })
      .then((res) => {
        const data = Array.isArray(res.data) ? res.data : []
        setListings(data)
        setSelected((prev) => data.find((l) => l.id === prev?.id) || data[0] || null)
      })
      .catch(() => setListings([]))
      .finally(() => setLoading(false))
  }

  const loadBookings = () => {
    if (!isCustomer) return
    api
      .get('/bookings/my-bookings')
      .then((res) => setMyBookings(Array.isArray(res.data) ? res.data : []))
      .catch(() => setMyBookings([]))
  }

  useEffect(() => {
    loadListings()
  }, [originFilter, destFilter, truckTypeFilter])

  useEffect(() => {
    loadBookings()
  }, [isCustomer])

  const sorted = useMemo(() => sortListings(listings, sortId), [listings, sortId])
  const activeCount = listings.filter((l) => l.status === 'ACTIVE').length

  const bookingStateFor = (listingId) => {
    const b = myBookings.find((bk) => bk.route_id === listingId)
    if (!b) return null
    return b.status // PENDING | CONFIRMED | REJECTED | CANCELLED | COMPLETED
  }

  return (
    <div className="space-y-4 py-2 bg-surface">
      {/* Top search experience + demo notice banner */}
      <SearchHero resultCount={activeCount} />

      {/* Map + marketplace split workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT: corridor map (Stitch 5 columns, sticky on desktop) */}
        <section className="xl:col-span-5 flex flex-col gap-3 xl:sticky xl:top-20">
          <div className="bg-white rounded-xl p-3 shadow-sm border border-slate-200 flex flex-col gap-2">
            <div className="flex items-center justify-between border-b border-outline-variant/40 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-orange-600 text-[20px]">near_me</span>
                <h2 className="font-headline-sm text-[17px] uppercase text-slate-900 font-bold tracking-tight">
                  Active Corridor Radar
                </h2>
              </div>
              <span className="font-label-sm text-[10px] px-2 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed font-bold uppercase flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-ping"></span>{' '}
                {activeCount} Listed
              </span>
            </div>

            <CorridorRadar selected={selected} />

            {/* Consolidation terminals (Stitch waypoint cards, real endpoints) */}
            {selected && (
              <div className="flex flex-col gap-2 pt-1">
                <span className="font-label-sm text-[11px] uppercase text-slate-500 font-bold">
                  Corridor Endpoints
                </span>
                <div className="grid grid-cols-2 gap-2">                    <div className="p-2 rounded-lg bg-surface-container-low border border-outline-variant/30 flex items-center gap-2">
                    <span className="material-symbols-outlined text-orange-600 text-[18px] shrink-0">warehouse</span>
                    <div className="overflow-hidden">
                      <p className="font-label-md text-[12px] uppercase font-bold truncate">
                        {selected.origin.split(',')[0]}
                      </p>
                      <p className="font-body-sm text-[11px] text-slate-500 truncate">Pickup Node</p>
                    </div>
                  </div>                    <div className="p-2 rounded-lg bg-surface-container-low border border-outline-variant/30 flex items-center gap-2">
                    <span className="material-symbols-outlined text-blue-600 text-[18px] shrink-0">hub</span>
                    <div className="overflow-hidden">
                      <p className="font-label-md text-[12px] uppercase font-bold truncate">
                        {selected.destination.split(',')[0]}
                      </p>
                      <p className="font-body-sm text-[11px] text-slate-500 truncate">Destination Node</p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT: verified haulers feed (Stitch 7 columns) */}
        <section className="xl:col-span-7 flex flex-col gap-3">
          {/* Header & sorting bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-container-lowest p-3 px-4 rounded-xl shadow-sm border border-outline-variant/30">
            <div className="flex items-center gap-2">
              <h2 className="font-headline-md text-[20px] uppercase text-slate-900 font-bold tracking-tight">
                Verified Available Trucks
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-primary text-on-primary font-label-sm text-[10.5px] font-bold">
                {listings.length} LISTED
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-500">
              <span className="pr-1 font-label-sm uppercase text-slate-500 font-bold text-[11px]">SORT:</span>
              {SORTS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSortId(s.id)}
                  className={`px-3 py-1 rounded-lg font-bold text-[11px] uppercase cursor-pointer transition-colors ${
                    sortId === s.id
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'bg-surface-container hover:bg-surface-container-high text-on-surface font-semibold'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Cards container */}
          {loading ? (
            <div className="bg-surface-container-lowest rounded-xl py-16 text-center border border-outline-variant/30 space-y-3">
              <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <p className="text-xs font-medium text-on-surface-variant">Scanning listed corridors…</p>
            </div>
          ) : sorted.length === 0 ? (
            <div className="bg-surface-container-lowest rounded-xl py-16 text-center border border-outline-variant/30 space-y-3">
              <span className="material-symbols-outlined text-[40px] text-on-surface-variant/40">search_off</span>
              <p className="font-headline-sm text-[17px] font-bold text-on-surface uppercase">No Corridors Found</p>
              <p className="font-body-sm text-[12px] text-on-surface-variant max-w-sm mx-auto">
                Try widening your origin or destination search — drivers post new routes daily.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3" id="haulers-card-list">
              {sorted.map((l) => {
                const bookingState = bookingStateFor(l.id)
                return (
                  <div key={l.id} className="relative">
                    <HaulerCard
                      listing={l}
                      isSelected={selected?.id === l.id}
                      onSelect={() => setSelected(l)}
                      onBook={setBookingListing}
                    />
                    {/* Existing booking state chip (real data) */}
                    {bookingState && (
                      <span
                        className={`absolute top-3 right-3 px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border ${
                          bookingState === 'CONFIRMED'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : bookingState === 'IN_TRANSIT'
                            ? 'bg-orange-100 text-orange-800 border-orange-300'
                            : bookingState === 'PENDING'
                            ? 'bg-amber-100 text-amber-900 border-amber-300'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        YOUR REQUEST: {bookingState.replace('_', ' ')}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {/* Booking modal (Stitch confirm flow, real POST /bookings/) */}
      <BookingModal
        listing={bookingListing}
        open={!!bookingListing}
        onClose={() => setBookingListing(null)}
        onBooked={loadBookings}
      />
    </div>
  )
}
