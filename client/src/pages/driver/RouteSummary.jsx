import { DEMO_TELEMETRY } from './demoData'
import { formatKm } from './driverData'

const STATUS_PILL_STYLES = {
  'ON THE WAY': {
    pill: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    dot: 'bg-emerald-600',
  },
  'AT PICKUP': {
    pill: 'bg-blue-100 text-blue-800 border-blue-300',
    dot: 'bg-blue-600',
  },
  'AT DROP': {
    pill: 'bg-orange-100 text-orange-800 border-orange-300',
    dot: 'bg-orange-600',
  },
  'DELAYED / ISSUE': {
    pill: 'bg-amber-100 text-amber-900 border-amber-300',
    dot: 'bg-amber-600',
  },
}

/**
 * RouteSummary — "Today's Route" hero (Stitch section 3): origin → next drop →
 * final milestones, high-visibility progress bar, next-milestone strip, and the
 * three glanceable telemetry tiles.
 *
 * Data policy:
 *  - Origin/destination/distance: real values from the active route listing.
 *  - Progress %, speeds, ETAs, milestones: Stitch demo telemetry (the backend
 *    does not yet track GPS progress) — shown identically to the design.
 */
export default function RouteSummary({
  corridor,
  tripStatus,
  completedKm,
  totalKm,
  percentComplete,
  startedLabel,
  totalDistanceLabel,
  estTripTimeLabel,
  currentSpeedLabel,
}) {
  const pill = STATUS_PILL_STYLES[tripStatus] || STATUS_PILL_STYLES['ON THE WAY']
  const progress = corridor.isDemo
    ? DEMO_TELEMETRY.percentComplete
    : percentComplete

  const completedLabel = corridor.isDemo
    ? `${DEMO_TELEMETRY.completedKm.toLocaleString('en-IN')} km`
    : `${formatKm(completedKm)} km`
  const totalLabel = corridor.isDemo
    ? `${DEMO_TELEMETRY.totalKm.toLocaleString('en-IN')} km`
    : `${formatKm(totalKm)} km`

  return (
    <section className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 flex flex-col gap-3">
      {/* Header with live status pill */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-orange-600 text-[20px]">navigation</span>
          <h1 className="font-headline-sm text-[17px] uppercase font-bold text-slate-900 tracking-tight leading-none">
            Today's Route
          </h1>
        </div>
        <div
          className={`px-2.5 py-1 rounded-full font-label-md text-[11px] font-bold uppercase flex items-center gap-1.5 border ${pill.pill}`}
        >
          <span className={`w-2 h-2 rounded-full animate-pulse ${pill.dot}`}></span>
          {tripStatus}
        </div>
      </div>

      {/* Milestones Flow */}
      <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 flex flex-col gap-2">
        <div className="flex items-center justify-between text-[13px]">
          {/* Origin */}
          <div className="flex flex-col text-left min-w-0">
            <span className="font-label-sm text-[10px] text-slate-500 uppercase font-bold tracking-wider">
              Origin
            </span>
            <span className="font-headline-sm text-[16px] font-bold text-slate-900 uppercase leading-tight truncate max-w-[110px]">
              {corridor.originName}
            </span>
            <span className="font-code-telemetry text-[11px] text-slate-600 font-medium truncate max-w-[110px]">
              {startedLabel}
            </span>
          </div>

          <span className="material-symbols-outlined text-slate-400 text-[18px] shrink-0">trending_flat</span>

          {/* Next Stop */}
          <div className="flex flex-col items-center text-center px-1 min-w-0">
            <span className="font-label-sm text-[10px] text-orange-700 uppercase font-bold tracking-wider bg-orange-100 px-1.5 py-0.5 rounded border border-orange-200">
              Next Drop
            </span>
            <span className="font-headline-sm text-[16px] font-bold text-orange-800 uppercase leading-tight truncate max-w-[110px]">
              {corridor.isDemo ? DEMO_TELEMETRY.nextStopName : corridor.destName}
            </span>
            <span className="font-code-telemetry text-[11px] text-orange-950 font-bold truncate max-w-[110px]">
              {corridor.isDemo ? DEMO_TELEMETRY.nextStopEtaLabel : 'Final Drop'}
            </span>
          </div>

          <span className="material-symbols-outlined text-slate-400 text-[18px] shrink-0">trending_flat</span>

          {/* Terminus */}
          <div className="flex flex-col items-end text-right min-w-0">
            <span className="font-label-sm text-[10px] text-slate-500 uppercase font-bold tracking-wider">
              Final
            </span>
            <span className="font-headline-sm text-[16px] font-bold text-slate-900 uppercase leading-tight truncate max-w-[110px]">
              {corridor.destName}
            </span>
            <span className="font-code-telemetry text-[11px] text-slate-600 font-medium truncate max-w-[110px]">
              {DEMO_TELEMETRY.finalEtaLabel}
            </span>
          </div>
        </div>

        {/* High-visibility Progress bar */}
        <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-200">
          <div className="flex items-center justify-between text-[11.5px] font-medium gap-2">
            <span className="text-slate-700 font-code-telemetry truncate">
              <strong className="text-slate-900 font-bold">{completedLabel}</strong> / {totalLabel} completed
            </span>
            <span className="font-label-md text-emerald-700 font-bold uppercase tracking-wider text-[12px] shrink-0">
              {progress}% COMPLETE
            </span>
          </div>
          <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden p-0.5">
            <div
              className="h-full bg-emerald-600 rounded-full transition-all duration-500 relative"
              style={{ width: `${progress}%` }}
            >
              <div className="absolute inset-0 bg-white/20 animate-pulse"></div>
            </div>
          </div>
        </div>

        {/* Next Milestone Strip */}
        <div className="flex items-center justify-between gap-2 pt-1 text-[12px] text-slate-700 bg-white rounded-lg px-2.5 py-1.5 border border-slate-200">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="material-symbols-outlined text-blue-600 text-[17px] shrink-0">signpost</span>
            <span className="truncate">
              Next Milestone:{' '}
              <strong className="text-slate-900">
                {corridor.isDemo ? DEMO_TELEMETRY.nextMilestoneName : corridor.destName}
              </strong>
            </span>
          </div>
          <span className="font-code-telemetry font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 shrink-0">
            {corridor.isDemo
              ? DEMO_TELEMETRY.nextMilestoneDistance
              : `DROP AT ${corridor.destName.toUpperCase()}`}
          </span>
        </div>
      </div>

      {/* Key Trip Telemetry Grid */}
      <div className="grid grid-cols-3 gap-2">
        <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-center">
          <span className="font-label-sm text-[10px] uppercase text-slate-500 font-bold block">
            Total Distance
          </span>
          <span className="font-headline-sm text-[17px] font-bold text-slate-900 block mt-0.5">
            {totalDistanceLabel}
          </span>
        </div>
        <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-center">
          <span className="font-label-sm text-[10px] uppercase text-slate-500 font-bold block">
            Est. Trip Time
          </span>
          <span className="font-headline-sm text-[17px] font-bold text-slate-900 block mt-0.5">
            {estTripTimeLabel}
          </span>
        </div>
        <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-center">
          <span className="font-label-sm text-[10px] uppercase text-slate-500 font-bold block">
            Current Speed
          </span>
          <span className="font-headline-sm text-[17px] font-bold text-emerald-700 block mt-0.5">
            {currentSpeedLabel}
          </span>
        </div>
      </div>
    </section>
  )
}
