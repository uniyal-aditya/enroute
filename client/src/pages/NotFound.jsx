import { useNavigate } from 'react-router-dom'

export default function NotFound() {
  const navigate = useNavigate()
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-16">
      <div className="bg-surface-container-lowest rounded-xl p-10 shadow-sm border border-outline-variant/30 text-center max-w-sm w-full flex flex-col items-center gap-4">
        <span className="material-symbols-outlined text-[48px] text-on-surface-variant/50">wrong_location</span>
        <h1 className="font-headline-md text-headline-md uppercase font-bold text-on-surface tracking-tight">
          Page Not Found
        </h1>
        <p className="font-body-md text-body-md text-on-surface-variant">
          This corridor doesn't exist on the exchange.
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="h-11 px-5 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-headline-sm text-headline-sm uppercase tracking-wide font-bold transition-colors"
        >
          Back to Marketplace
        </button>
      </div>
    </div>
  )
}
