import { TRIP_STATUSES, ISSUE_TYPES } from './driverData'

/**
 * CockpitModals — the three cockpit modals (Stitch sections at bottom):
 *  1. Update Trip Status — ON THE WAY / AT PICKUP / AT DROP / DELAYED-ISSUE
 *  2. Shipment Details — route, weight, drop, Cargo ID + Call Customer / POD
 *  3. Report Issue — Tyre/Breakdown, Road Blocked, Toll Gate Delay, RTO/Checkpost
 *
 * Presentation matches Stitch: bottom sheet on mobile, centered dialog ≥sm.
 * POD is honest: without a backend upload endpoint it records the request and
 * shows a toast; it does not pretend a camera/upload completed.
 */
export function StatusModal({ open, currentStatus, onClose, onSelect }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-xl max-w-md w-full p-4 shadow-2xl border border-slate-200 flex flex-col gap-3.5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-orange-600 text-[20px]">update</span>
            <h4 className="font-headline-sm text-[17px] uppercase font-bold text-slate-900">
              Update Trip Status
            </h4>
          </div>
          <button
            className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
            onClick={onClose}
            type="button"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>
        <p className="font-body-sm text-[12px] text-slate-600">Select your current trip status.</p>
        <div className="grid grid-cols-1 gap-2">
          {TRIP_STATUSES.map((s) => {
            const isCurrent = s.label === currentStatus
            const tone =
              s.tone === 'emerald'
                ? 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100'
                : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
            return (
              <button
                key={s.id}
                className={`flex items-center justify-between p-3 rounded-lg border text-left active:scale-98 transition-all cursor-pointer ${tone}`}
                onClick={() => onSelect(s.label)}
                type="button"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`material-symbols-outlined ${
                      s.tone === 'emerald'
                        ? 'text-emerald-700'
                        : s.tone === 'blue'
                        ? 'text-blue-600'
                        : s.tone === 'orange'
                        ? 'text-orange-600'
                        : 'text-amber-600'
                    }`}
                  >
                    {s.icon}
                  </span>
                  <span className="font-headline-sm text-[15px] font-bold text-slate-900 uppercase">
                    {s.label}
                  </span>
                </div>
                {isCurrent ? (
                  <span className="text-[11px] font-bold text-emerald-800">CURRENT</span>
                ) : (
                  <span className="text-[11px] font-medium text-slate-500">{s.hint}</span>
                )}
              </button>
            )
          })}
        </div>
        <button
          className="w-full h-10 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-label-md text-[12px] uppercase font-bold transition-colors cursor-pointer"
          onClick={onClose}
          type="button"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

const SHIPMENT_STAGES = ['CONFIRMED', 'IN_TRANSIT', 'DELIVERED']

export function ShipmentModal({ shipment, onClose, onCallCustomer, onUploadPOD, onAdvance, advancing }) {
  if (!shipment) return null
  const stageIdx = shipment.badge === 'IN TRANSIT' ? 1 : 0
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-xl max-w-md w-full p-4 shadow-2xl border border-slate-200 flex flex-col gap-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <div className="flex flex-col min-w-0">
            <span className="font-label-sm text-[10px] uppercase font-bold text-orange-600">
              Loaded Shipment
            </span>
            <h4 className="font-headline-sm text-[17px] uppercase font-bold text-slate-900 truncate">
              {shipment.title}
            </h4>
          </div>
          <button
            className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer shrink-0"
            onClick={onClose}
            type="button"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>
        <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex flex-col gap-2 text-[12px]">
          <div className="flex justify-between gap-2">
            <span className="text-slate-500 shrink-0">Route:</span>
            <strong className="text-slate-900 font-code-telemetry text-right">{shipment.route}</strong>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500 shrink-0">Weight on Truck:</span>
            <strong className="text-orange-600 font-bold">{shipment.weight}</strong>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500 shrink-0">Drop Location:</span>
            <strong className="text-slate-900 text-right">{shipment.dropLocation}</strong>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500 shrink-0">Cargo ID:</span>
            <strong className="text-emerald-700 font-mono">#{shipment.cargoId}</strong>
          </div>
        </div>

        {/* Shipment stage (real backend lifecycle) */}
        <div className="flex items-center justify-between gap-1 px-1">
          {SHIPMENT_STAGES.map((stage, i) => {
            const reached = i <= stageIdx
            return (
              <div key={stage} className="flex flex-col items-center gap-1 flex-1">
                <span
                  className={`h-2 w-2 rounded-full ${reached ? 'bg-orange-600' : 'bg-slate-300'} ${
                    i === stageIdx ? 'ring-4 ring-orange-500/20' : ''
                  }`}
                />
                <span
                  className={`font-label-sm text-[9px] uppercase font-bold tracking-wide ${
                    reached ? 'text-slate-900' : 'text-slate-400'
                  }`}
                >
                  {stage === 'IN_TRANSIT' ? 'IN TRANSIT' : stage}
                </span>
              </div>
            )
          })}
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            className="h-11 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-label-md text-[12px] uppercase font-bold transition-colors cursor-pointer"
            onClick={onCallCustomer}
            type="button"
          >
            Call Customer
          </button>
          <button
            className="h-11 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-headline-sm text-[14px] uppercase font-bold tracking-wide transition-colors cursor-pointer disabled:opacity-60"
            onClick={onAdvance}
            disabled={advancing}
            type="button"
          >
            {advancing ? 'Saving…' : shipment.badge === 'IN TRANSIT' ? 'Mark Delivered' : 'Start Transit'}
          </button>
        </div>
        <p className="font-body-sm text-[10.5px] text-slate-400 text-center -mt-1">
          Status updates sync to the shipper's tracking timeline.
        </p>
      </div>
    </div>
  )
}

export function IssueModal({ open, onClose, onSelect }) {
  if (!open) return null
  const toneClass = {
    orange: 'text-orange-600',
    blue: 'text-blue-600',
    purple: 'text-purple-600',
    emerald: 'text-emerald-600',
  }
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-xl max-w-md w-full p-4 shadow-2xl border border-slate-200 flex flex-col gap-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-amber-600 text-[20px]">report_problem</span>
            <h4 className="font-headline-sm text-[17px] uppercase font-bold text-slate-900">
              Report Enroute Issue
            </h4>
          </div>
          <button
            className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
            onClick={onClose}
            type="button"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>
        <p className="font-body-sm text-[12px] text-slate-600">
          Select the issue so it can be recorded and reviewed.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {ISSUE_TYPES.map((i) => (
            <button
              key={i.id}
              className="p-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-left flex flex-col gap-1 cursor-pointer"
              onClick={() => onSelect(i.label)}
              type="button"
            >
              <span className={`material-symbols-outlined ${toneClass[i.tone]}`}>{i.icon}</span>
              <span className="font-headline-sm text-[13px] font-bold text-slate-900">{i.label}</span>
            </button>
          ))}
        </div>
        <button
          className="w-full h-10 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-label-md text-[12px] uppercase font-bold transition-colors cursor-pointer"
          onClick={onClose}
          type="button"
        >
          Close
        </button>
      </div>
    </div>
  )
}
