import { useTranslation } from 'react-i18next'
import { CheckIcon } from '../../../components/icons.jsx'
import Button from '../../../components/ui/Button.jsx'

// US-33 step 4: how many tasks were created and how many rows were skipped. The board has
// already reloaded (useConfirmImport), so Done just closes the dialog.
export default function ImportResultStep({ outcome, headingRef, headingId, onDone }) {
  const { t } = useTranslation(['workspace', 'common'])
  const { createdCount, skippedCount } = outcome
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-nav-active text-action">
          <CheckIcon />
        </span>
        <div className="flex flex-col gap-1.5">
          <h2 id={headingId} ref={headingRef} tabIndex={-1} className="text-xl font-semibold text-body outline-none sm:text-2xl">
            {t('workspace:import.result.heading', { count: createdCount })}
          </h2>
          <p role="status" className="text-sm text-muted">
            {t('workspace:import.result.added', { count: createdCount })}
            {skippedCount > 0
              ? t('workspace:import.result.skipped', { count: skippedCount })
              : t('workspace:import.result.noneSkipped')}
          </p>
        </div>
      </div>
      <div className="mt-2 flex justify-end">
        <Button onClick={onDone}>{t('common:actions.done')}</Button>
      </div>
    </div>
  )
}
