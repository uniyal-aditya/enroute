import { parseTons } from './driverData'

/**
 * CapacityCard — "Truck Capacity" (Stitch section 5): headline free space,
 * loaded/free split bar, legend, and the two micro-actions.
 *
 * Data policy: when a real route exists, total/available come from the listing
 * (loaded derived as total − available). Without a route the card shows the
 * Stitch demo split (2.4 T free of 8.0 T).
 */
export default function CapacityCard({
  capacity,
  onAcceptMoreLoads,
  onUpdateCapacity,
}) {
  return (
    <section className="bg-white rounded-xl p-3.5 shadow-sm border border-slate-200 flex flex-col gap-2.5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-2 gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="material-symbols-outlined text-orange-600 text-[19px]">inventory_2</span>
          <h3 className="font-headline-sm text-[15px] uppercase text-slate-900 font-bold tracking-tight">
            Truck Capacity
          </h3>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 font-label-sm text-[10.5px] uppercase font-bold border border-orange-200 truncate max-w-[150px]">
          {capacity.truckType}
        </span>
      </div>

      {/* Gauge & Bar Split */}
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <div className="min-w-0">
            <span className="font-headline-lg text-[22px] font-bold text-orange-600 leading-none">
              {capacity.headlineFree}
            </span>
            <span className="font-label-md text-[12px] font-bold text-slate-700 uppercase ml-1">
              Available Space
            </span>
          </div>
          <span className="font-code-telemetry text-[12px] text-slate-500 font-medium shrink-0">
            {capacity.totalLabel}
          </span>
        </div>

        {/* Capacity Split Bar */}
        <div className="w-full h-4 bg-slate-100 rounded-lg overflow-hidden flex border border-slate-200 p-0.5">
          <div
            className="h-full bg-slate-800 rounded-l-md flex items-center justify-center text-[9.5px] font-bold text-white tracking-wider font-code-telemetry overflow-hidden whitespace-nowrap"
            style={{ width: `${capacity.loadedPct}%` }}
          >
            {capacity.barLoadedLabel}
          </div>
          <div
            className="h-full bg-orange-500 rounded-r-md flex items-center justify-center text-[9.5px] font-bold text-white tracking-wider font-code-telemetry overflow-hidden whitespace-nowrap"
            style={{ width: `${capacity.freePct}%` }}
          >
            {capacity.barFreeLabel}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 px-0.5">
          <span className="flex items-center gap-1 min-w-0">
            <span className="w-2 h-2 rounded bg-slate-800 inline-block shrink-0"></span>{' '}
            <span className="truncate">{capacity.loadedLabel}</span>
          </span>
          <span className="flex items-center gap-1 min-w-0">
            <span className="w-2 h-2 rounded bg-orange-500 inline-block shrink-0"></span>{' '}
            <span className="truncate">{capacity.freeLabel}</span>
          </span>
        </div>
      </div>

      {/* Micro-actions for Driver */}
      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
        <button
          className="h-10 rounded-lg bg-orange-50 hover:bg-orange-100 border border-orange-200 text-orange-900 font-label-md text-[12px] uppercase font-bold flex items-center justify-center gap-1 active:scale-98 transition-colors cursor-pointer"
          onClick={onAcceptMoreLoads}
          type="button"
        >
          <span className="material-symbols-outlined text-[16px] text-orange-600">add_box</span>
          <span>Accept More Loads</span>
        </button>
        <button
          className="h-10 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 font-label-md text-[12px] uppercase font-bold flex items-center justify-center gap-1 active:scale-98 transition-colors cursor-pointer"
          onClick={onUpdateCapacity}
          type="button"
        >
          <span className="material-symbols-outlined text-[16px] text-slate-600">tune</span>
          <span>Update Capacity</span>
        </button>
      </div>
    </section>
  )
}
