import { DEMO_DRIVER_NAME } from './demoData'

/**
 * DriverHeader — sticky top bar: brand pill, live driver identity with ONLINE
 * ping, trip notifications bell, and sign-out (real authenticated session).
 */
export default function DriverHeader({
  name,
  corridorLabel,
  onBellClick,
  unreadCount = 0,
  onSignOut,
}) {
  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs md:static md:z-10">
      <div className="px-4 py-3 flex items-center justify-between gap-3 max-w-md md:max-w-6xl mx-auto">
        {/* Brand + Driver Pill */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-orange-600 flex items-center justify-center shadow-xs shrink-0 text-white">
            <span className="material-symbols-outlined text-[22px]">local_shipping</span>
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-headline-md text-[19px] tracking-wider text-slate-900 uppercase font-bold leading-none">
                ENROUTE
              </span>
              <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white font-label-sm text-[10px] uppercase font-bold tracking-wider leading-none">
                DRIVER
              </span>
            </div>
            <span className="font-label-sm text-[9.5px] text-slate-500 uppercase tracking-wider font-semibold leading-tight mt-0.5 truncate max-w-[170px] md:max-w-none">
              TRIP COCKPIT • {corridorLabel || 'No active corridor'}
            </span>
          </div>
        </div>

        {/* Driver Identity & Live Status Indicator */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2 bg-slate-100/90 px-2 py-1.5 rounded-lg border border-slate-200">
            <div className="relative w-8 h-8 rounded-full overflow-hidden bg-orange-600 flex items-center justify-center text-white font-headline-sm text-[13px] font-bold shrink-0 border border-slate-300">
              {(name || DEMO_DRIVER_NAME).charAt(0).toUpperCase()}
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-600 ring-2 ring-white"></span>
            </div>
            <div className="hidden sm:flex flex-col text-left pr-0.5">
              <span className="font-headline-sm text-[13px] font-bold text-slate-900 leading-tight truncate max-w-[120px] md:max-w-[180px]">
                {name || DEMO_DRIVER_NAME}
              </span>
              <span className="font-label-sm text-[9.5px] text-emerald-700 font-bold uppercase tracking-wider flex items-center gap-0.5 leading-none mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-ping"></span> ONLINE
              </span>
            </div>
          </div>

          {/* Notification Bell — dot shows any unread, count shows up to 9+ */}
          <button
            aria-label={`Trip notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
            className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-700 relative cursor-pointer active:scale-95 transition-all"
            onClick={onBellClick}
            type="button"
          >
            <span className="material-symbols-outlined text-[20px]">notifications</span>
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-orange-600 text-white font-code-telemetry text-[9px] font-bold flex items-center justify-center border border-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {/* Sign out */}
          {onSignOut && (
            <button
              aria-label="Sign out"
              title="Sign out"
              className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-rose-50 hover:text-rose-700 border border-slate-200 flex items-center justify-center text-slate-600 cursor-pointer active:scale-95 transition-all"
              onClick={onSignOut}
              type="button"
            >
              <span className="material-symbols-outlined text-[20px]">logout</span>
            </button>
          )}
        </div>
      </div>
    </header>
  )
}
