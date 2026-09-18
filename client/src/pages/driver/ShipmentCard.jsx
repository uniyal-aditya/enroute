

const BADGE_TONES = {
  blue: 'bg-blue-100 text-blue-800 border-blue-200',
  orange: 'bg-orange-100 text-orange-900 border-orange-300',
}

const ICON_TONES = {
  slate: 'text-slate-700',
  orange: 'text-orange-600',
}

function ShipmentArticle({ shipment, onViewDetails, onAdvance, advancing }) {
  const showDrop =
    shipment.dropLocation && shipment.customer && shipment.dropLocation !== shipment.customer
  const canAdvance = typeof onAdvance === 'function' && shipment.bookingId != null
  const advanceLabel = shipment.badge === 'IN TRANSIT' ? 'Mark Delivered' : 'Start Transit'
  return (
    <article className="bg-white rounded-xl p-3.5 shadow-sm border border-slate-200 flex flex-col gap-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className={`material-symbols-outlined text-[18px] shrink-0 ${ICON_TONES[shipment.iconTone] || 'text-slate-700'}`}>
              {shipment.icon}
            </span>
            <h4 className="font-headline-sm text-[15px] uppercase font-bold text-slate-900 leading-tight min-w-0">
              {shipment.title}
            </h4>
          </div>
          <span className="font-body-sm text-[11.5px] text-slate-600 mt-0.5 truncate">
            {shipment.bookingRef}
          </span>
        </div>
        <span
          className={`px-2 py-0.5 rounded font-label-sm text-[10px] uppercase font-bold border shrink-0 ${
            BADGE_TONES[shipment.badgeTone] || BADGE_TONES.blue
          }`}
        >
          {shipment.badge}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5 py-2 px-2.5 rounded-lg bg-slate-50 text-[11px] border border-slate-200">
        <div className="min-w-0">
          <span className="font-label-sm text-[9.5px] uppercase text-slate-500 font-bold block">Route</span>
          <span className="font-body-md text-[11.5px] font-bold text-slate-900 truncate block">
            {shipment.route}
          </span>
        </div>
        <div className="min-w-0">
          <span className="font-label-sm text-[9.5px] uppercase text-slate-500 font-bold block">Weight</span>
          <span className="font-body-md text-[11.5px] font-bold text-orange-600 truncate block">
            {shipment.weight}
          </span>
        </div>
        <div className="min-w-0">
          <span className="font-label-sm text-[9.5px] uppercase text-slate-500 font-bold block">
            {showDrop ? 'Drop Location' : 'Customer'}
          </span>
          <span className="font-body-md text-[11.5px] font-semibold text-slate-800 truncate block">
            {showDrop ? shipment.dropLocation : shipment.customer}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1 text-[11px] text-slate-500 min-w-0">
          {shipment.footerNote ? (
            <>
              <span className="material-symbols-outlined text-[15px] shrink-0">schedule</span>
              <span className="truncate">{shipment.footerNote}</span>
            </>
          ) : (
            <>
              <span className="material-symbols-outlined text-[15px] text-slate-400 shrink-0">inventory_2</span>
              <span className="truncate">
                Cargo ID: <strong className="font-mono text-slate-700">#{shipment.cargoId}</strong>
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {canAdvance && (
            <button
              className="h-8 px-3 rounded-lg bg-orange-600 hover:bg-orange-700 active:scale-98 text-white font-label-md text-[11px] uppercase font-bold cursor-pointer transition-colors disabled:opacity-60 flex items-center gap-1"
              onClick={() => onAdvance(shipment)}
              disabled={advancing}
              type="button"
            >
              <span className="material-symbols-outlined text-[14px]">
                {shipment.badge === 'IN TRANSIT' ? 'task_alt' : 'local_shipping'}
              </span>
              {advancing ? 'Saving…' : advanceLabel}
            </button>
          )}
          <button
            className="h-8 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 active:scale-98 text-slate-800 font-label-md text-[11px] uppercase font-bold border border-slate-200 cursor-pointer transition-colors"
            onClick={() => onViewDetails(shipment)}
            type="button"
          >
            View Details
          </button>
        </div>
      </div>
    </article>
  )
}

export default function ShipmentSection({ shipments, onViewDetails, onAdvance, advancingId }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h3 className="font-headline-md text-[16px] uppercase text-slate-900 font-bold tracking-tight">
            Active Shipments
          </h3>
          <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white font-label-sm text-[10px] font-bold shrink-0">
            {shipments.length} ONBOARD
          </span>
        </div>
        {shipments.length > 0 && (
          <span className="font-code-telemetry text-[11px] text-slate-500 font-medium truncate">
            {totalLoadLabel(shipments)}
          </span>
        )}
      </div>

      {shipments.map((s) => (
        <ShipmentArticle
          key={s.id}
          shipment={s}
          onViewDetails={onViewDetails}
          onAdvance={onAdvance}
          advancing={advancingId === s.id}
        />
      ))}
    </section>
  )
}

function totalLoadLabel(shipments) {
  if (!Array.isArray(shipments) || shipments.length === 0) return null
  const total = shipments.reduce((sum, s) => {
    const m = String(s.weight || '').match(/([\d.]+)\s*(?:ton|tonne)/i)
    const kg = String(s.weight || '').match(/([\d.]+)\s*kg/i)
    const t = m ? parseFloat(m[1]) : kg ? parseFloat(kg[1]) / 1000 : 0
    return sum + t
  }, 0)
  if (total <= 0) return null
  return `Total Load: ${total >= 1 ? `${total.toFixed(1)} MT` : `${Math.round(total * 1000)} kg`}`
}
