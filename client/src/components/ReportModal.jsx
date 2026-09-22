/**
 * ReportModal — shared report submission modal for reporting a counterparty
 * (driver or shipper) or a specific booking/route. Posts to POST /api/reports/
 * with full context; operations reviews in the admin panel.
 *
 * Extracted from HaulerCard so the driver cockpit can reuse it for vetting
 * shippers; the customer marketplace passes identical props.
 */
import { useState } from 'react'
import toast from 'react-hot-toast'
import api, { getApiError } from '../api/client'

const REPORT_CATEGORIES = [
  { id: 'USER_MISCONDUCT', label: 'Counterparty Misconduct', icon: 'gpp_bad' },
  { id: 'BOOKING_ISSUE', label: 'Booking Issue', icon: 'receipt_long' },
  { id: 'SUSPICIOUS_ACTIVITY', label: 'Suspicious Activity', icon: 'policy' },
  { id: 'FALSE_DECLARATION', label: 'False Legality Declaration', icon: 'gavel' },
  { id: 'OTHER', label: 'Other Problem', icon: 'flag' },
]

export default function ReportModal({
  targetName,
  contextLine,
  reportedUserId,
  bookingId = null,
  routeId = null,
  onClose,
  onReported,
}) {
  const [category, setCategory] = useState(REPORT_CATEGORIES[0].id)
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await api.post('/reports/', {
        category,
        title: `Report on ${targetName} (${contextLine})`,
        description,
        reported_user_id: reportedUserId,
        booking_id: bookingId,
        route_id: routeId,
      })
      toast.success('Report submitted — Enroute operations will review it.')
      onReported()
    } catch (err) {
      toast.error(getApiError(err, 'Could not submit the report'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-surface-container-lowest rounded-t-2xl sm:rounded-xl max-w-md w-full p-4 shadow-2xl border border-outline-variant/40 flex flex-col gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-outline-variant/30 pb-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-error text-[20px]">flag</span>
            <h4 className="font-headline-sm text-[17px] uppercase font-bold">Report a Problem</h4>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg hover:bg-surface-container flex items-center justify-center cursor-pointer"
            aria-label="Close"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>
        <p className="font-body-sm text-[12px] text-on-surface-variant">
          Reporting <strong className="text-on-surface">{targetName}</strong> · {contextLine}. Enroute operations
          reviews every report.
        </p>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            {REPORT_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`p-2.5 rounded-lg border text-left flex flex-col gap-1 cursor-pointer transition-colors ${
                  category === c.id
                    ? 'border-primary bg-primary/5'
                    : 'border-outline-variant/40 bg-surface-container-low hover:bg-surface-container'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[18px] ${
                    category === c.id ? 'text-primary' : 'text-on-surface-variant'
                  }`}
                >
                  {c.icon}
                </span>
                <span className="font-headline-sm text-[12px] font-bold">{c.label}</span>
              </button>
            ))}
          </div>
          <textarea
            rows={3}
            maxLength={800}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              category === 'FALSE_DECLARATION'
                ? 'Why do you believe this listing\'s legality declaration is false? Describe what you observed…'
                : 'What happened? Include booking details if relevant…'
            }
            className="w-full p-2.5 rounded-lg border border-outline-variant/40 bg-surface-container-low text-[12.5px] focus:border-primary focus:outline-none"
          />
          {category === 'FALSE_DECLARATION' && (
            <p className="font-body-sm text-[11px] text-on-surface-variant bg-surface-container-low rounded-lg p-2.5 border border-outline-variant/30">
              False declarations are serious: if operations confirms it, the driver's account is automatically
              suspended and all their listings return for re-review. Please describe specific observations.
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-10 rounded-lg border border-outline-variant/40 bg-surface-container-low font-label-md text-[12px] uppercase font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex-1 h-10 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-label-md text-[12px] uppercase font-bold cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Sending…' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
