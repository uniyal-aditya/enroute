import RealRouteMap from '../../components/RealRouteMap.jsx'

/**
 * RouteMapPanel — "Active Route Map" for the driver cockpit. Real interactive
 * map (OpenStreetMap + OSRM driving route between the corridor endpoints);
 * expand/collapse retained for glanceability on mobile.
 */
export default function RouteMapPanel({
  corridor,
  isExpanded,
  onToggleExpand,
}) {
  return (
    <section className="bg-white rounded-xl p-3.5 shadow-sm border border-slate-200 flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="material-symbols-outlined text-blue-600 text-[19px] shrink-0">map</span>
          <h2 className="font-headline-sm text-[15px] uppercase text-slate-900 font-bold tracking-tight truncate">
            Active Route Map{corridor.label ? ` (${corridor.label})` : ''}
          </h2>
        </div>
        <span className="font-code-telemetry text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded shrink-0">
          {corridor.totalKmLabel || ''}
        </span>
      </div>

      <div className={isExpanded ? 'h-96' : 'h-56'}>
        <RealRouteMap
          origin={corridor.originPoint}
          destination={corridor.destPoint}
          originLabel={corridor.originName}
          destinationLabel={corridor.destName}
          heightClass="h-full"
        />
      </div>

      {/* Map controls */}
      <button
        className="h-10 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 active:scale-98 text-slate-800 font-label-md text-[11.5px] uppercase font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        onClick={onToggleExpand}
        type="button"
      >
        <span className="material-symbols-outlined text-[17px] text-orange-600">
          {isExpanded ? 'close_fullscreen' : 'aspect_ratio'}
        </span>
        <span>{isExpanded ? 'Collapse Map' : 'Expand Map'}</span>
      </button>
    </section>
  )
}
