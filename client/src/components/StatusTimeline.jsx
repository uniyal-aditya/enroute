import { AlertCircle, Check } from 'lucide-react'

/**
 * Booking lifecycle stepper — Stitch token retint of the existing 5-stage
 * timeline; same stage logic, same REJECTED/CANCELLED honest states.
 */
export default function StatusTimeline({ status }) {
  const isRejected = status === 'REJECTED'
  const isCancelled = status === 'CANCELLED'

  if (isRejected) {
    return (
      <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 flex items-center gap-2.5 font-body-sm text-[12px] text-rose-800">
        <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
        <div>
          <span className="font-bold uppercase">Request Declined:</span> The driver was unable to accept this booking. You can request space on other active routes.
        </div>
      </div>
    )
  }

  if (isCancelled) {
    return (
      <div className="rounded-lg border border-outline-variant/40 bg-surface-container-low p-3 flex items-center gap-2.5 font-body-sm text-[12px] text-on-surface-variant">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <div>
          <span className="font-bold uppercase">Route Cancelled:</span> This corridor trip was cancelled by the driver.
        </div>
      </div>
    )
  }

  let currentStep = 1
  if (status === 'PENDING') currentStep = 2
  if (status === 'CONFIRMED') currentStep = 3
  if (status === 'IN_TRANSIT') currentStep = 4
  if (status === 'COMPLETED') currentStep = 5

  const steps = [
    { num: 1, label: 'Submitted' },
    { num: 2, label: 'Driver Review' },
    { num: 3, label: 'Confirmed' },
    { num: 4, label: 'In Transit' },
    { num: 5, label: 'Delivered' },
  ]

  return (
    <div className="py-1.5">
      <div className="flex items-start justify-between relative">
        {/* Connecting line */}
        <div className="absolute left-6 right-6 top-3.5 -translate-y-1/2 h-0.5 bg-outline-variant/50 -z-0">
          <div
            className="h-full bg-secondary transition-all duration-300"
            style={{ width: `${((Math.min(currentStep, 5) - 1) / 4) * 100}%` }}
          />
        </div>

        {steps.map((step) => {
          const isDone = currentStep >= step.num
          const isCurrent = currentStep === step.num

          return (
            <div key={step.num} className="flex flex-col items-center relative z-10 text-center">
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-full font-label-sm text-[11px] transition-all shadow-sm ${
                  isDone
                    ? 'bg-secondary text-white'
                    : isCurrent
                    ? 'bg-secondary-fixed text-on-secondary-fixed ring-4 ring-secondary/20'
                    : 'bg-surface-container-lowest text-on-surface-variant/60 border border-outline-variant/40'
                }`}
              >
                {isDone ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : step.num}
              </div>
              <span
                className={`mt-1.5 font-label-sm text-[10.5px] uppercase font-bold ${
                  isCurrent ? 'text-secondary' : isDone ? 'text-on-surface' : 'text-on-surface-variant/60'
                }`}
              >
                {step.label}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
