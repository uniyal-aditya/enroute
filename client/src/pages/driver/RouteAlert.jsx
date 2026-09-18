import { DEMO_ROUTE_ALERT } from './demoData'

/**
 * RouteAlert — compact amber alert (Stitch section 7) for the active trip.
 * The alert content is demo data: the backend has no traffic/rain source yet.
 * Toggling only switches the displayed routing suggestion — it is presented
 * as a suggestion, not a live route recalculation.
 */
export default function RouteAlert({ alternateRouteActive, onToggleAlternate }) {
  return (
    <section
      className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-slate-900 flex flex-col gap-2 shadow-xs"
      id="route-alert-box"
    >
      <div className="flex items-start gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-900 flex items-center justify-center shrink-0 mt-0.5">
          <span className="material-symbols-outlined text-[20px]">warning</span>
        </div>
        <div className="flex-1 flex flex-col">
          <span className="font-headline-sm text-[14px] uppercase font-bold text-amber-950 leading-tight">
            {DEMO_ROUTE_ALERT.title}
          </span>
          <p className="font-body-sm text-[12px] text-amber-900 mt-0.5 leading-snug">
            {DEMO_ROUTE_ALERT.message}
            <strong className="font-bold">{DEMO_ROUTE_ALERT.delayLabel}</strong>.
          </p>
        </div>
      </div>
      <button
        className={`w-full h-9 rounded-lg border font-label-md text-[12px] uppercase font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer active:scale-98 ${
          alternateRouteActive
            ? 'bg-blue-600 text-white border-blue-700 hover:bg-blue-700'
            : 'border-amber-400 bg-amber-100 hover:bg-amber-200 text-amber-950'
        }`}
        onClick={onToggleAlternate}
        type="button"
      >
        <span className="material-symbols-outlined text-[16px]">alt_route</span>
        <span>
          {alternateRouteActive ? DEMO_ROUTE_ALERT.alternateLabel : 'VIEW ALTERNATE ROUTE'}
        </span>
      </button>
    </section>
  )
}
