/**
 * Footer — kept intentionally minimal: the Stitch customer reference has no
 * footer; this small neutral strip reuses only reference tokens (no marketing
 * sections, no invented stats, no dead links).
 */
export default function Footer() {
  return (
    <footer className="mt-auto border-t border-outline-variant/30 bg-surface-container/60">
      <div className="px-space-lg py-4 flex flex-col sm:flex-row items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-primary">local_shipping</span>
          <span className="font-label-md text-label-md uppercase font-bold text-on-surface">Enroute</span>
          <span className="px-1.5 py-0.5 rounded bg-primary-fixed text-on-primary-fixed font-label-sm text-label-sm uppercase font-bold">SIH-26205</span>
        </div>
        <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-widest">
          Shared Freight &amp; City Capacity Exchange
        </span>
      </div>
    </footer>
  )
}
