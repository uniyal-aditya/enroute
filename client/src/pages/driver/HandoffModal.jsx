import { useState } from 'react'

/**
 * HandoffModal — driver enters the 6-digit parcel handoff code shown by the
 * shipper (pickup) or recipient (delivery). Stitch presentation: bottom
 * sheet on mobile, centered dialog ≥sm. The code belongs to the customer;
 * the driver can never see it in the app — they must get it at handoff.
 */
export default function HandoffModal({ data, onClose, onSubmit, busy }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')

  if (!data) return null
  const isPickup = data.kind === 'pickup'

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (code.length !== 6) {
      setError('Enter the 6-digit code.')
      return
    }
    try {
      await onSubmit(data.bookingId, data.kind, code)
      setCode('')
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-xl max-w-md w-full p-4 shadow-2xl border border-slate-200 flex flex-col gap-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <div className="flex items-center gap-2">
            <span className={`material-symbols-outlined text-[20px] ${isPickup ? 'text-blue-600' : 'text-emerald-600'}`}>
              {isPickup ? 'fork_lift' : 'task_alt'}
            </span>
            <h4 className="font-headline-sm text-[17px] uppercase font-bold text-slate-900">
              {isPickup ? 'Verify Pickup' : 'Verify Delivery'}
            </h4>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer"
            aria-label="Close"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <p className="font-body-sm text-[12px] text-slate-600">
          {isPickup
            ? 'Ask the shipper for their 6-digit pickup code and enter it to confirm the parcel is on your truck.'
            : 'Ask the recipient for their 6-digit delivery code and enter it to complete the handover.'}
        </p>

        {data.cargoLabel && (
          <p className="font-code-telemetry text-[12px] text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
            Consignment: <strong>{data.cargoLabel}</strong>
          </p>
        )}

        <form onSubmit={submit} className="flex flex-col gap-3">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="••••••"
            className="w-full h-14 rounded-lg border-2 border-slate-300 text-center font-headline-lg text-[28px] font-bold tracking-[0.4em] text-slate-900 focus:border-orange-600 focus:outline-none"
          />
          {error && <p className="font-body-sm text-[12px] text-red-700">{error}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg border border-slate-300 bg-slate-50 text-slate-700 font-label-md text-[12px] uppercase font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || code.length !== 6}
              className="h-10 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-label-md text-[12px] uppercase font-bold cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Verifying…' : isPickup ? 'Start Transit' : 'Complete Delivery'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
