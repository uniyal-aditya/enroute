import RealRouteMap from '../../components/RealRouteMap.jsx'

/**
 * CorridorRadar — the selected hauler's real corridor on a real interactive
 * map (OpenStreetMap tiles + OSRM driving route). Replaces the old SVG
 * schematic. Parent panel supplies the header and endpoint cards.
 */
export default function CorridorRadar({ selected }) {
  const hasRoute = !!selected

  if (!hasRoute) {
    return (
      <div className="w-full h-72 rounded-xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center gap-2 text-center px-6" id="corridor-map-container">
        <span className="material-symbols-outlined text-[34px] text-slate-300">near_me</span>
        <p className="font-headline-sm text-[15px] uppercase font-bold text-slate-500">No Corridor Selected</p>
        <p className="font-body-sm text-[12px] text-slate-400">
          Pick a hauler card to inspect its live route on the map.
        </p>
      </div>
    )
  }

  const originPoint = { lat: Number(selected.origin_lat), lng: Number(selected.origin_lng) }
  const destPoint = { lat: Number(selected.dest_lat), lng: Number(selected.dest_lng) }

  return (
    <div id="corridor-map-container">
      <RealRouteMap
        origin={originPoint}
        destination={destPoint}
        originLabel={selected.origin}
        destinationLabel={selected.destination}
        heightClass="h-72"
      />

      {/* Bottom telemetry bar — real listing data */}
      <div className="mt-2 p-2.5 rounded-lg bg-slate-900 text-white flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-orange-500" />
            <span className="font-headline-sm text-[14px] uppercase font-bold text-slate-100 truncate">
              {selected.driver?.name || 'Verified Hauler'} · {selected.truck_type}
            </span>
          </div>
          <p className="font-body-sm text-[11px] text-slate-400 truncate">
            {selected.origin.split(',')[0]} ➔ {selected.destination.split(',')[0]} ({Number(selected.distance_km).toLocaleString('en-IN')} KM)
          </p>
        </div>
        <div className="text-right shrink-0">
          <span className="font-headline-sm text-[15px] font-bold text-emerald-400 block leading-none">
            ₹{Number(selected.rate_per_km).toLocaleString('en-IN')}/km
          </span>
          <span className="font-code-telemetry text-[10px] text-slate-400 uppercase">Route Rate</span>
        </div>
      </div>
    </div>
  )
}
