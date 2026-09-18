/**
 * DriverBottomNav — fixed bottom navigation (Stitch section 9).
 * Exactly four tabs: HOME · CAPACITY · BOOKINGS · PROFILE.
 */
export default function DriverBottomNav({
  activeTab,
  onTabChange,
  bookingsCount = 0,
}) {
  const tabs = [
    { id: 'home', label: 'HOME', icon: 'home' },
    { id: 'capacity', label: 'CAPACITY', icon: 'crop_free' },
    { id: 'bookings', label: 'BOOKINGS', icon: 'receipt_long' },
    { id: 'profile', label: 'PROFILE', icon: 'account_circle' },
  ]

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-lg border-t border-slate-200 shadow-[0_-2px_10px_rgba(0,0,0,0.05)]">
      <div className="max-w-md mx-auto h-16 px-3 grid grid-cols-4 items-center text-center">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] py-1 cursor-pointer transition-colors ${
                isActive ? 'text-orange-600 font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
              onClick={() => onTabChange(tab.id)}
            >
              <span className="relative">
                <span className="material-symbols-outlined text-[23px]">{tab.icon}</span>
                {tab.id === 'bookings' && (
                  <span className="absolute -top-1 -right-2 w-4 h-4 rounded-full bg-orange-600 text-white text-[9.5px] font-bold flex items-center justify-center font-code-telemetry">
                    {bookingsCount}
                  </span>
                )}
              </span>
              <span className="font-label-sm text-[11px] uppercase tracking-tight">{tab.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
