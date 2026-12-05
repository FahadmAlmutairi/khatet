import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage } from '../../api/errors.js'
import { useCreateTask } from '../../api/hooks.js'
import Button from '../../components/ui/Button.jsx'
import Dialog, { MobileBackBar } from '../../components/ui/Dialog.jsx'
import DiscardChangesDialog from '../../components/ui/DiscardChangesDialog.jsx'
import { SAVE_SHORTCUT_HINT, changedFields, sameValues, submitOnCtrlEnter, useLiveFieldErrors } from '../../components/ui/formState.js'
import { rememberCardPositions } from '../../lib/motion.js'
import TaskFields from './TaskFields.jsx'
import { emptyTaskValues } from './taskValues.js'
import { ErrorSummary, FieldError } from '../../components/ui/Field.jsx'

// US-13: title and at least one assignee are required; a new task starts in To Do.
// Figma: a centred window on desktop (1068:11244) and a full page on mobile (736:2).
// Phase (US-20) arrives in Sprint 3, so its field stays hidden.
export default function CreateTaskDialog({ open, onClose, projectId, members, onCreated }) {
  const { t } = useTranslation(['workspace', 'common'])
  const createTask = useCreateTask(projectId)
  const [values, setValues] = useState(emptyTaskValues)
  const [confirming, setConfirming] = useState(false)
  const titleId = useId()
  const summaryRef = useRef(null)
  const { error, fieldErrors, fieldsChanged } = useLiveFieldErrors(createTask)
  // After a failed save, focus moves to the summary, which links to each field (Figma: Create task errors).
  useEffect(() => {
    if (createTask.error?.fieldErrors?.length) summaryRef.current?.focus()
  }, [createTask.error])

  const fieldLabels = {
    title: t('workspace:task.titleLabel'),
    assigneeIds: t('workspace:task.assigneesLabel'),
    dueDate: t('workspace:task.dueDateLabel'),
    priority: t('workspace:task.priorityLabel'),
  }

  function close() {
    setConfirming(false)
    setValues(emptyTaskValues())
    createTask.reset()
    onClose()
  }

  // T1: ask before throwing away what was typed.
  function requestClose() {
    if (sameValues(values, emptyTaskValues())) close()
    else setConfirming(true)
  }

  function change(next) {
    fieldsChanged(changedFields(values, next))
    setValues(next)
  }

  function submit(event) {
    event.preventDefault()
    rememberCardPositions()
    createTask.mutate(values, {
      onSuccess: (task) => {
        close()
        onCreated(task)
      },
    })
  }

  return (
    <Dialog open={open} onClose={requestClose} variant="page" labelledBy={titleId}>
      <MobileBackBar label={t('workspace:board.title')} onBack={requestClose} title={t('workspace:task.createMobileTitle')} />
      <form onSubmit={submit} onKeyDown={submitOnCtrlEnter} noValidate className="flex flex-col gap-4 px-5 pt-3 pb-6 sm:p-6">
        <h2 id={titleId} className="sr-only text-2xl font-semibold text-body sm:not-sr-only">
          {t('workspace:task.createTitle')}
        </h2>
        {fieldErrors.length > 0 && (
          <ErrorSummary
            ref={summaryRef}
            title={t('workspace:task.fixFields', { count: fieldErrors.length })}
            errors={fieldErrors}
            labels={fieldLabels}
          />
        )}
        <TaskFields values={values} onChange={change} members={members} error={error} />
        {createTask.isError && !createTask.error.fieldErrors?.length && (
          <FieldError role="alert">{errorMessage(createTask.error)}</FieldError>
        )}
        <div className="mt-2 flex justify-end gap-3 sm:mt-4">
          <p aria-hidden="true" className="me-auto hidden self-center text-xs text-muted lg:block">
            {SAVE_SHORTCUT_HINT}
          </p>
          <Button variant="secondary" onClick={requestClose} className="max-sm:hidden">
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" aria-keyshortcuts="Control+Enter Meta+Enter" loading={createTask.isPending} fullOnPhone>
            {t('workspace:task.createButton')}
          </Button>
        </div>
      </form>
      <DiscardChangesDialog open={confirming} onKeep={() => setConfirming(false)} onDiscard={close} />
    </Dialog>
  )
}
