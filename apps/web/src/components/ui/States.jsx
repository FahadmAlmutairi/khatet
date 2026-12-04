import { useTranslation } from 'react-i18next'
import InfoTip from './InfoTip.jsx'
import Button, { Spinner } from './Button.jsx'
import { useTakingLong } from './useTakingLong.js'

export function LoadingState({ label, slowMessage }) {
  const { t } = useTranslation('common')
  const slow = useTakingLong(Boolean(slowMessage))
  return (
    <div role="status" className="flex flex-col gap-2 py-12 text-muted">
      <div className="flex items-center gap-3">
        <Spinner className="size-5" />
        <span>{label ? `${label}…` : t('states.loading')}</span>
      </div>
      {slow && <p className="ps-8 text-label">{slowMessage}</p>}
    </div>
  )
}

export function ErrorState({ title, message, onRetry }) {
  const { t } = useTranslation('common')
  return (
    <div role="alert" className="rounded-xl border border-line bg-white p-6">
      <h2 className="text-lg font-semibold text-heading">{title ?? t('states.errorTitle')}</h2>
      {message && <p className="mt-1 text-base">{message}</p>}
      {onRetry && (
        <Button variant="secondary" className="mt-4" onClick={onRetry}>
          {t('actions.tryAgain')}
        </Button>
      )}
    </div>
  )
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line bg-white px-6 py-12 text-center">
      <h2 className="text-xl font-semibold text-heading">{title}</h2>
      <div className="max-w-lg text-base text-muted">{children}</div>
      {action}
    </div>
  )
}

// A short state label (for example "View only") whose reason sits behind an info tip.
export function StateBadge({ label, children }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-nav-active py-1 pe-2 ps-2.5 text-xs font-medium text-heading">
      {label}
      <InfoTip label={`About ${label}`}>{children}</InfoTip>
    </span>
  )
}

export function Notice({ children, tone = 'info' }) {
  // Figma: Notice / View only (light sage, no border).
  const toneClass = tone === 'warning' ? 'bg-priority-high-bg/60 text-priority-high-text' : 'bg-nav-active text-heading'
  return <div className={`rounded-[10px] px-3.5 py-3 text-sm leading-5 ${toneClass}`}>{children}</div>
}
