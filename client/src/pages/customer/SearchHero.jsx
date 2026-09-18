import { useNavigate } from 'react-router-dom'

const CARGO_CATEGORIES = [
  'Electronics / Fragile Goods',
  'Textiles & Garments',
  'Agricultural Produce',
  'FMCG / Packaged Goods',
  'Furniture / Heavy Items',
  'Industrial Equipment',
  'Medical Supplies',
  'Other',
]

/**
 * Search hero — origin/destination/cargo/weight inputs that filter the
 * marketplace in place via URL query params (read by CustomerMarketplace).
 */
export default function SearchHero({ resultCount }) {
  const navigate = useNavigate()

  const onSubmit = (e) => {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const params = new URLSearchParams()
    const origin = String(fd.get('origin') || '').trim()
    const destination = String(fd.get('destination') || '').trim()
    if (origin) params.set('origin', origin)
    if (destination) params.set('destination', destination)
    navigate(`/?${params.toString()}`)
  }

  return (
    <section
      className="bg-surface-container-lowest rounded-xl p-3 shadow-sm border border-outline-variant/30 flex flex-col gap-3"
      id="marketplace-search"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant/40 pb-3">
        <div>
          <h1 className="font-headline-lg text-[28px] sm:text-[32px] uppercase text-on-surface leading-tight font-bold tracking-tight">
            Book Shared Freight &amp; City Truck Capacity
          </h1>
          <p className="font-body-md text-[13px] text-on-surface-variant">
            Instant matches with listed return haulers across National Highways &amp; City Corridors
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-2.5 py-1 rounded-lg bg-tertiary-fixed text-on-tertiary-fixed font-label-sm text-[10.5px] uppercase tracking-wider font-bold flex items-center gap-1 border border-tertiary">
            <span className="material-symbols-outlined text-[16px]">verified</span> Enroute Listed
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-surface-container text-on-surface font-label-sm text-[10.5px] uppercase tracking-wider font-bold flex items-center gap-1 border border-outline-variant/40">
            <span className="material-symbols-outlined text-[16px]">handshake</span> Direct Booking
          </span>
        </div>
      </div>

      <form
        className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        onSubmit={onSubmit}
        id="marketplace-search-form"
      >
        {/* FROM */}
        <div className="md:col-span-3 flex flex-col gap-1">
          <label className="font-label-sm text-[11px] uppercase text-slate-500 font-bold flex items-center justify-between" htmlFor="search-origin">
            <span>From (Pickup Node)</span>
            <span className="text-primary font-code-telemetry text-[10px]">ORIGIN</span>
          </label>
          <div className="relative flex items-center">
            <span className="material-symbols-outlined absolute left-3 text-primary text-[18px]">trip_origin</span>
            <input
              id="search-origin"
              name="origin"
              className="w-full h-11 pl-9 pr-3 rounded-lg bg-surface-container-low border border-outline-variant/40 font-body-md text-[13px] text-on-surface focus:outline-none focus:border-primary focus:bg-surface-container-lowest transition-all"
              placeholder="City, hub or industrial area..."
              type="text"
            />
          </div>
        </div>

        {/* TO */}
        <div className="md:col-span-3 flex flex-col gap-1">
          <label className="font-label-sm text-[11px] uppercase text-slate-500 font-bold flex items-center justify-between" htmlFor="search-destination">
            <span>To (Destination Node)</span>
            <span className="text-secondary font-code-telemetry text-[10px]">TERMINAL</span>
          </label>
          <div className="relative flex items-center">
            <span className="material-symbols-outlined absolute left-3 text-secondary text-[18px]">location_on</span>
            <input
              id="search-destination"
              name="destination"
              className="w-full h-11 pl-9 pr-3 rounded-lg bg-surface-container-low border border-outline-variant/40 font-body-md text-[13px] text-on-surface focus:outline-none focus:border-secondary focus:bg-surface-container-lowest transition-all"
              placeholder="City or terminal..."
              type="text"
            />
          </div>
        </div>

        {/* CARGO & WEIGHT */}
        <div className="md:col-span-4 flex flex-col gap-1">
          <label className="font-label-sm text-[11px] uppercase text-slate-500 font-bold flex items-center justify-between" htmlFor="search-cargo">
            <span>Cargo Category &amp; Weight</span>
            <span className="text-on-surface-variant/60 font-code-telemetry text-[10px]">PAYLOAD</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <div className="relative flex items-center">
              <select
                id="search-cargo"
                name="cargo"
                className="w-full h-11 pl-3 pr-7 rounded-lg bg-surface-container-low border border-outline-variant/40 font-body-md text-[13px] text-on-surface focus:outline-none focus:border-primary appearance-none cursor-pointer"
              >
                {CARGO_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <span className="material-symbols-outlined absolute right-2 text-on-surface-variant text-[18px] pointer-events-none">
                expand_more
              </span>
            </div>
            <div className="relative flex items-center">
              <input
                id="search-weight"
                className="w-full h-11 pl-3 pr-10 rounded-lg bg-surface-container-low border border-outline-variant/40 font-body-md text-[13px] text-on-surface focus:outline-none focus:border-primary font-bold"
                placeholder="Weight"
                step="0.5"
                type="number"
              />
              <span className="absolute right-3 font-label-md text-[12px] uppercase text-on-surface-variant font-bold pointer-events-none">
                KG
              </span>
            </div>
          </div>
        </div>

        {/* CTA */}
        <div className="md:col-span-2">
          <button
            className="w-full h-11 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-headline-sm text-[16px] uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all font-bold cursor-pointer"
            type="submit"
          >
            <span className="material-symbols-outlined text-[20px]">search_insights</span>
            <span className="truncate">
              FIND MATCHES{resultCount > 0 ? ` (${resultCount})` : ''}
            </span>
          </button>
        </div>
      </form>
    </section>
  )
}
