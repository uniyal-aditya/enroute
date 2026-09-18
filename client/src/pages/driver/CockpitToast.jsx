import { useEffect, useRef, useState } from 'react'

/**
 * CockpitToast — dark banner toast at the top of the cockpit (Stitch pattern).
 * Kept separate from react-hot-toast so the cockpit's Material Symbols icons
 * and driver-first styling stay identical to the finalized design.
 *
 * useCockpitToast() returns { toast, showToast } — render <ToastBanner /> once.
 */
export function useCockpitToast() {
  const [toast, setToast] = useState({ show: false, message: '', icon: 'check_circle' })
  const timeoutRef = useRef(null)

  useEffect(
    () => () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    },
    []
  )

  const showToast = (message, icon = 'check_circle') => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    setToast({ show: true, message, icon })
    timeoutRef.current = setTimeout(() => {
      setToast((prev) => ({ ...prev, show: false }))
    }, 3200)
  }

  return { toast, showToast }
}

export function ToastBanner({ toast }) {
  return (
    <div
      className={`fixed top-16 left-4 right-4 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-2.5 transition-all duration-300 transform max-w-md mx-auto border border-slate-700 ${
        toast.show
          ? 'translate-y-0 opacity-100 pointer-events-auto'
          : '-translate-y-12 opacity-0 pointer-events-none'
      }`}
    >
      <span className="material-symbols-outlined text-orange-400 text-[20px] shrink-0">
        {toast.icon}
      </span>
      <span className="font-body-md text-[12.5px] font-medium leading-tight">{toast.message}</span>
    </div>
  )
}
