import { useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import '../utils/mapIcons.js'

/**
 * RealRouteMap — real interactive map (OpenStreetMap tiles via Leaflet) that
 * draws the actual DRIVING route between origin and destination using the
 * public OSRM demo router. Falls back to a straight corridor line when the
 * routing service is unreachable. Used on the marketplace (corridor panel)
 * and the driver cockpit (active route), replacing the old SVG schematics.
 */

const OSRM_URL = 'https://router.project-osrm.org/route/v1/driving'

// Cache road geometry per origin/destination pair so reselecting a card is instant.
const routeCache = new Map()
const cacheKey = (o, d) => `${o.lat.toFixed(4)},${o.lng.toFixed(4)}|${d.lat.toFixed(4)},${d.lng.toFixed(4)}`

/** Haversine distance in km — used when OSRM is unreachable. */
function haversineKm(a, b) {
  const R = 6371
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

async function fetchRoadRoute(origin, destination) {
  const key = cacheKey(origin, destination)
  if (routeCache.has(key)) return routeCache.get(key)

  const url = `${OSRM_URL}/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`OSRM ${res.status}`)
  const data = await res.json()
  const route = data?.routes?.[0]
  if (!route?.geometry?.coordinates?.length) throw new Error('No route in OSRM response')

  const coords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng])
  const result = {
    coords,
    distanceKm: Math.round(route.distance / 100) / 10, // 1 decimal
    durationH: route.duration / 3600,
    real: true,
  }
  routeCache.set(key, result)
  return result
}

function FitBounds({ coords }) {
  const map = useMap()
  useEffect(() => {
    if (!coords || coords.length < 2) return
    try {
      map.fitBounds(L.latLngBounds(coords), { padding: [32, 32] })
    } catch (e) {
      console.warn('fitBounds failed:', e)
    }
  }, [map, coords])
  return null
}

function MarkerLayer({ points }) {
  const map = useMap()
  const addedRef = useRef([])
  useEffect(() => {
    // Clean previous
    addedRef.current.forEach((m) => map.removeLayer(m))
    addedRef.current = points
      .filter((p) => p && Number.isFinite(+p.lat) && Number.isFinite(+p.lng))
      .map((p) =>
        L.marker([+p.lat, +p.lng], {
          icon: L.divIcon({
            className: '',
            html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${p.color};color:#fff;box-shadow:0 2px 6px rgba(0,0,0,.35);border:2px solid #fff;font-size:14px;"><span class="material-symbols-outlined" style="font-size:16px;line-height:1;">${p.icon || 'place'}</span></div>`,
            iconSize: [28, 28],
            iconAnchor: [14, 14],
            popupAnchor: [0, -14],
          }),
        }).addTo(map)
      )
    return () => {
      addedRef.current.forEach((m) => map.removeLayer(m))
      addedRef.current = []
    }
  }, [map, points])
  return null
}

export default function RealRouteMap({
  origin,
  destination,
  originLabel = 'Origin',
  destinationLabel = 'Destination',
  heightClass = 'h-64',
  interactive = true,
}) {
  const [road, setRoad] = useState(null) // { coords, distanceKm, real }
  const [status, setStatus] = useState('loading') // loading | ok | fallback

  const valid =
    origin && destination &&
    Number.isFinite(+origin.lat) && Number.isFinite(+origin.lng) &&
    Number.isFinite(+destination.lat) && Number.isFinite(+destination.lng)

  useEffect(() => {
    if (!valid) return
    let cancelled = false
    setStatus('loading')
    setRoad(null)
    fetchRoadRoute(
      { lat: +origin.lat, lng: +origin.lng },
      { lat: +destination.lat, lng: +destination.lng }
    )
      .then((r) => {
        if (!cancelled) {
          setRoad(r)
          setStatus('ok')
        }
      })
      .catch(() => {
        if (!cancelled) setStatus('fallback')
      })
    return () => {
      cancelled = true
    }
  }, [valid, origin?.lat, origin?.lng, destination?.lat, destination?.lng])

  const o = valid ? { lat: +origin.lat, lng: +origin.lng } : null
  const d = valid ? { lat: +destination.lat, lng: +destination.lng } : null
  const straightKm = useMemo(() => (o && d ? haversineKm(o, d) : null), [o, d])

  const lineCoords = road?.coords?.length >= 2 ? road.coords : o && d ? [[o.lat, o.lng], [d.lat, d.lng]] : null

  const markers = useMemo(
    () =>
      o && d
        ? [
            { ...o, color: '#ea580c', icon: 'trip_origin', label: originLabel },
            { ...d, color: '#16a34a', icon: 'location_on', label: destinationLabel },
          ]
        : [],
    [o, d, originLabel, destinationLabel]
  )

  if (!valid) {
    return (
      <div className={`flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 text-xs gap-1 ${heightClass}`}>
        <span className="material-symbols-outlined text-[22px] text-slate-400">map</span>
        Map coordinates unavailable for this route
      </div>
    )
  }

  return (
    <div className={`relative rounded-xl overflow-hidden border border-slate-200 shadow-sm ${heightClass}`} data-testid="real-route-map">
      <MapContainer
        center={[(o.lat + d.lat) / 2, (o.lng + d.lng) / 2]}
        zoom={6}
        scrollWheelZoom={interactive}
        dragging={interactive}
        touchZoom={interactive}
        doubleClickZoom={interactive}
        zoomControl={interactive}
        className="h-full w-full z-0"
      >
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://carto.com/">CARTO</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />

        {lineCoords && (
          <Polyline
            positions={lineCoords}
            pathOptions={{
              color: '#ea580c',
              weight: 5,
              opacity: 0.9,
              lineCap: 'round',
              dashArray: road?.real ? null : '8 6',
            }}
          />
        )}

        <MarkerLayer points={markers} />
        <FitBounds coords={lineCoords} />
      </MapContainer>

      {/* Route telemetry chip */}
      <div className="absolute bottom-2 left-2 right-2 z-[500] flex items-center justify-between gap-2 pointer-events-none">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/95 backdrop-blur px-2.5 py-1.5 text-[11px] font-bold text-slate-800 border border-slate-200 shadow-sm">
          <span className={`w-2 h-2 rounded-full ${status === 'ok' ? 'bg-emerald-500' : status === 'fallback' ? 'bg-amber-500' : 'bg-blue-500 animate-pulse'}`} />
          {status === 'ok' && road?.real && (
            <>
              <span className="font-code-telemetry">{road.distanceKm.toLocaleString('en-IN')} KM ROAD ROUTE</span>
              {road.durationH > 0 && (
                <span className="text-slate-500 font-semibold">· ~{road.durationH < 1 ? `${Math.round(road.durationH * 60)} min` : `${Math.round(road.durationH)} hr`}</span>
              )}
            </>
          )}
          {status === 'fallback' && <span className="font-code-telemetry">~{Math.round(straightKm).toLocaleString('en-IN')} KM (STRAIGHT LINE)</span>}
          {status === 'loading' && <span className="font-code-telemetry">LOADING ROUTE…</span>}
        </span>
      </div>
    </div>
  )
}
