import { useTranslation } from 'react-i18next'
import { errorMessage, fieldError } from '../../../api/errors.js'
import { useConfirmImport } from '../../../api/hooks.js'
import { CheckIcon } from '../../../components/icons.jsx'
import Button from '../../../components/ui/Button.jsx'
import { FieldError } from '../../../components/ui/Field.jsx'
import { formatDueDate, priorityLabel, statusLabel } from '../../../lib/domain.js'
import { fieldLabel } from './importFields.js'

// A short line under the title with what else the row fills, so the owner can check it.
function rowDetails(values, t) {
  const parts = [statusLabel(values.status)]
  if (values.priority) parts.push(t('workspace:import.preview.priorityDetail', { priority: priorityLabel(values.priority) }))
  if (values.dueDate) parts.push(t('workspace:import.preview.dueDetail', { date: formatDueDate(values.dueDate) }))
  if (values.assignees?.length) parts.push(values.assignees.map((name) => `@${name}`).join(', '))
  return parts.join(' · ')
}

// US-33 step 3: every row of the file, ready or with its problems in words. A list, not a wide
// table, so it reads well on a phone. Rows with problems are shown first, since those are the
// ones the owner needs to look at. Confirm creates only the ready rows; Cancel creates nothing.
export default function ImportPreviewStep({ projectId, upload, mapping, result, headingRef, headingId, onBack, onCancel, onImported }) {
  const { t } = useTranslation(['workspace', 'common'])
  const confirm = useConfirmImport(projectId)
  const { validCount, skippedCount, rows } = result
  const visible = [...rows.filter((row) => row.errors.length > 0), ...rows.filter((row) => row.errors.length === 0)]
  const serverProblem = confirm.isError ? fieldError(confirm.error, 'csv') ?? fieldError(confirm.error, 'mapping') ?? errorMessage(confirm.error) : null

  function submit() {
    confirm.mutate({ csv: upload.csv, mapping }, { onSuccess: onImported })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <h2 id={headingId} ref={headingRef} tabIndex={-1} className="text-xl font-semibold text-body outline-none sm:text-2xl">
          {t('workspace:import.preview.heading')}
        </h2>
        <p role="status" className="text-sm text-muted">
          {t('workspace:import.preview.readySummary', { valid: validCount, total: rows.length, count: rows.length })}
          {skippedCount > 0 && t('workspace:import.preview.skippedSummary', { skipped: skippedCount, count: skippedCount })}
        </p>
      </div>

      <ul className="flex max-h-[45vh] flex-col divide-y divide-line overflow-y-auto rounded-card border border-line bg-white" aria-label={t('workspace:import.preview.rowsListLabel')}>
        {visible.map((row) => {
          const ready = row.errors.length === 0
          return (
            <li key={row.line} className="flex gap-3 px-4 py-3">
              <span className="w-14 shrink-0 pt-0.5 text-sm text-muted">{t('workspace:import.preview.line', { line: row.line })}</span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="text-sm font-medium break-words text-body">{row.values.title || <span className="text-muted">{t('workspace:import.preview.noTitle')}</span>}</p>
                {ready ? (
                  <p className="flex items-center gap-1.5 text-sm text-muted">
                    <CheckIcon />
                    <span>
                      <span className="sr-only">{t('workspace:import.preview.readySr')}</span>
                      {rowDetails(row.values, t)}
                    </span>
                  </p>
                ) : (
                  <ul className="flex flex-col gap-0.5 text-sm text-blocked">
                    <li className="sr-only">{t('workspace:import.preview.willBeSkippedSr')}</li>
                    {row.errors.map((error) => (
                      <li key={`${error.field}-${error.message}`}>
                        {fieldLabel(error.field)}: {error.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      {validCount === 0 && (
        <p className="text-sm text-body">{t('workspace:import.preview.noneReady')}</p>
      )}
      {serverProblem && <FieldError>{serverProblem}</FieldError>}

      <div className="mt-2 flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={onBack} disabled={confirm.isPending}>
          {t('common:actions.back')}
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={confirm.isPending}>
          {t('common:actions.cancel')}
        </Button>
        {validCount > 0 && (
          <Button onClick={submit} loading={confirm.isPending}>
            {t('workspace:import.preview.importButton', { count: validCount })}
          </Button>
        )}
      </div>
    </div>
  )
}
