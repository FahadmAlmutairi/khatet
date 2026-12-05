import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage } from '../../api/errors.js'
import { useDeleteTaskWithUndo, useTask, useUpdateTask } from '../../api/hooks.js'
import { AvatarStack } from '../../components/Avatar.jsx'
import { ChatIcon, ChevronIcon, CloseIcon, ErrorIcon, MoreIcon, OverdueIcon, SmallCheckIcon } from '../../components/icons.jsx'
import PriorityBadge from '../../components/PriorityBadge.jsx'
import { STATUS_TONES } from '../../lib/statusTones.js'
import StatusIcon from '../../components/StatusIcon.jsx'
import Button from '../../components/ui/Button.jsx'
import Dialog from '../../components/ui/Dialog.jsx'
import DiscardChangesDialog from '../../components/ui/DiscardChangesDialog.jsx'
import { SAVE_SHORTCUT_HINT, changedFields, sameValues, submitOnCtrlEnter, useFocusFirstError, useLiveFieldErrors } from '../../components/ui/formState.js'
import Menu from '../../components/ui/Menu.jsx'
import InfoTip from '../../components/ui/InfoTip.jsx'
import { ErrorState, LoadingState, Notice, StateBadge } from '../../components/ui/States.jsx'
import { useToast } from '../../components/ui/toastContext.js'
import { dueLine, formatDueDate, laneOf, statusLabel, MAX_TEXT_LENGTH } from '../../lib/domain.js'
import { fadeOutCard, rememberCardPositions } from '../../lib/motion.js'
import { moveMenuItems } from './moveMenu.jsx'
import { useBoardLanes } from './lanes.js'
import { ColumnIcon } from './BoardColumnsEditor.jsx'
import TaskActivity from '../activity/TaskActivity.jsx'
import TaskFields from './TaskFields.jsx'
import { taskValues } from './taskValues.js'
import { FieldError } from '../../components/ui/Field.jsx'

// Colours of the Figma "Status Badge" component.
const outlineButton =
  'inline-flex h-11 items-center justify-center rounded-control border border-line bg-white text-label font-medium text-heading hover:bg-surface lg:h-10'

function TopBar({ eyebrow, children, onClose }) {
  const { t } = useTranslation('common')
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="min-w-0 truncate text-xs font-medium whitespace-pre text-muted">{eyebrow}</p>
      <div className="flex shrink-0 items-center gap-2">
        {children}
        <button type="button" onClick={onClose} aria-label={t('actions.close')} className={`${outlineButton} w-11 lg:w-10`}>
          <CloseIcon />
        </button>
      </div>
    </div>
  )
}

// US-16: the status pill is the control that changes the status.
// US-20: the pill names the task's column on this board, which may be renamed or added.
function StatusControl({ task, onMove }) {
  const { t } = useTranslation('workspace')
  const lanes = useBoardLanes()
  const lane = lanes?.find((item) => item.value === laneOf(task))
  const label = lane?.label ?? statusLabel(task.status)
  const icon = lane ? <ColumnIcon column={lane} /> : <StatusIcon status={task.status} />
  const tone = STATUS_TONES[task.status]
  if (!task.permissions.canMove) {
    return (
      <span className={`inline-flex h-9 w-fit items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors duration-300 ${tone}`}>
        {icon}
        {label}
      </span>
    )
  }
  return (
    <Menu
      label={t('task.statusLabel', { status: label })}
      align="left"
      listClassName="w-[260px]"
      buttonContent={
        <>
          {icon}
          {label}
          <ChevronIcon direction="down" size={12} />
        </>
      }
      buttonClassName={`inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-medium ring-2 ring-transparent transition-[box-shadow,filter] duration-150 hover:shadow-[0_2px_6px_rgba(38,54,41,0.16)] hover:ring-current/35 hover:brightness-[0.92] aria-expanded:ring-current/35 lg:h-9 ${tone}`}
      items={moveMenuItems(task, onMove, { heading: t('board.changeStatus'), note: true, lanes })}
    />
  )
}

function Detail({ label, children }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <dt className="text-xs font-medium tracking-[0.5px] text-muted uppercase">{label}</dt>
      <dd className="flex min-h-8 items-center gap-2 text-sm text-body">{children}</dd>
    </div>
  )
}

// US-17: only an In Progress task can be flagged; it stays In Progress.
function BlockedControl({ task }) {
  const { t } = useTranslation('workspace')
  const updateTask = useUpdateTask()
  const toast = useToast()
  const [reason, setReason] = useState(task.blockedReason ?? '')
  const [savedReason, setSavedReason] = useState(false)
  // When the reason changes elsewhere (Undo, another member), the field follows it.
  const [knownReason, setKnownReason] = useState(task.blockedReason ?? '')
  if ((task.blockedReason ?? '') !== knownReason) {
    setKnownReason(task.blockedReason ?? '')
    setReason(task.blockedReason ?? '')
  }
  const id = useId()

  // The reason saves itself when the field loses focus or on Enter, and says "Saved" for a moment.
  function saveReason() {
    if (reason === (task.blockedReason ?? '') || updateTask.isPending) return
    save(true, reason, { quiet: true, onSaved: () => setSavedReason(true) })
  }

  useEffect(() => {
    if (!savedReason) return undefined
    const timer = setTimeout(() => setSavedReason(false), 2000)
    return () => clearTimeout(timer)
  }, [savedReason])

  function save(isBlocked, blockedReason = reason, { quiet = false, onSaved } = {}) {
    const before = { isBlocked: task.isBlocked, blockedReason: task.blockedReason }
    updateTask.mutate(
      { taskId: task.id, patch: { isBlocked, blockedReason } },
      {
        onSuccess: () => {
          onSaved?.()
          if (quiet) return
          const message = isBlocked ? t('task.flaggedBlockedToast') : t('task.unflaggedBlockedToast')
          // Saving only the reason needs no Undo; turning the flag on or off does.
          if (before.isBlocked === isBlocked) return toast(message)
          toast(message, 'info', {
            onUndo: () => {
              setReason(before.blockedReason ?? '')
              save(before.isBlocked, before.blockedReason, { quiet: true })
            },
          })
        },
        onError: (error) => toast(errorMessage(error), 'error'),
      },
    )
  }

  return (
    <div className="flex flex-col gap-3 rounded-card border border-line p-4">
      <div className="flex items-center gap-3">
        <div className="flex flex-1 items-center gap-2">
          <p id={`${id}-label`} className="text-base font-medium text-body">
            {t('task.blockedLabel')}
          </p>
          <InfoTip label={t('task.aboutBlocked')}>{t('task.aboutBlockedBody')}</InfoTip>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={task.isBlocked}
          aria-labelledby={`${id}-label`}
          disabled={updateTask.isPending}
          onClick={() => save(!task.isBlocked)}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full"
        >
          <span
            aria-hidden="true"
            className={`relative h-[26px] w-11 rounded-full transition-colors ${task.isBlocked ? 'bg-action' : 'bg-[#c9cfc7]'}`}
          >
            <span
              className={`absolute top-[3px] start-[3px] size-5 rounded-full bg-white transition-transform ${task.isBlocked ? 'translate-x-[18px] rtl:-translate-x-[18px]' : ''}`}
            />
          </span>
        </button>
      </div>
      {task.isBlocked && (
        <form
          className="flex flex-col gap-1.5"
          onSubmit={(event) => {
            event.preventDefault()
            saveReason()
          }}
        >
          <label htmlFor={`${id}-reason`} className="text-xs font-medium text-body">
            {t('task.blockedReasonLabel')}
          </label>
          <input
            id={`${id}-reason`}
            dir="auto"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            onBlur={(event) => {
              // Turning the flag off from here clears the reason anyway, so only that change is sent.
              if (event.relatedTarget?.getAttribute('role') === 'switch') return
              saveReason()
            }}
            enterKeyHint="done"
            maxLength={MAX_TEXT_LENGTH}
            className="h-11 w-full rounded-lg border border-input bg-white px-3 text-base sm:text-sm text-body"
          />
          {/* There is no Save button: the reason saves itself and says so under the field. */}
          <p aria-live="polite" className="flex min-h-4 items-center gap-1 text-xs text-muted">
            {savedReason && (
              <>
                <SmallCheckIcon />
                {t('task.savedIndicator')}
              </>
            )}
          </p>
        </form>
      )}
    </div>
  )
}

function DeleteTaskDialog({ open, task, onCancel, onDeleted, projectId }) {
  const { t } = useTranslation(['workspace', 'common'])
  const deleteLater = useDeleteTaskWithUndo(projectId)
  const toast = useToast()

  // The card fades out, the cards below close the gap, and the server delete waits for the Undo time.
  async function remove() {
    onDeleted()
    await fadeOutCard(task.id)?.finished.catch(() => {})
    rememberCardPositions()
    const pending = deleteLater(task)
    toast(t('workspace:task.deletedToast', { title: task.title }), 'info', {
      onUndo: () => {
        rememberCardPositions()
        pending.restore()
      },
      onExpire: () =>
        pending.commit().catch((error) => toast(t('workspace:task.deleteFailedToast', { title: task.title, error: errorMessage(error) }), 'error')),
    })
  }

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={t('workspace:task.deleteConfirmTitle')}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            {t('common:actions.cancel')}
          </Button>
          <Button variant="danger" onClick={remove}>
            {t('workspace:task.deleteTask')}
          </Button>
        </>
      }
    >
      <p className="text-base">{t('workspace:task.deleteConfirmBody', { title: task.title })}</p>
    </Dialog>
  )
}

function TaskView({ task, titleId, eyebrow, usernames, onClose, onEdit, onDelete, onMove, onReferenceInChat }) {
  const { t } = useTranslation(['workspace', 'common'])
  const { canEdit, canDelete } = task.permissions
  const assignees = task.assigneeIds.map((id) => ({ id, username: usernames.get(id) ?? 'unknown' }))
  const due = dueLine(task.dueDate, task.status) ?? { overdue: false }

  return (
    <div className="flex flex-col gap-5">
      <TopBar eyebrow={eyebrow} onClose={onClose}>
        {/* US-25: every member can chat, so every member can mention the task there. */}
        {onReferenceInChat && (
          <button type="button" onClick={() => onReferenceInChat(task)} className={`${outlineButton} gap-2 max-sm:w-11 sm:px-4`}>
            <ChatIcon />
            {/* Icon only on phones, so the top bar fits beside the close button. */}
            <span className="max-sm:sr-only">{t('workspace:task.referenceInChat')}</span>
          </button>
        )}
        {canEdit && (
          <button type="button" onClick={onEdit} className={`${outlineButton} px-4`}>
            {t('common:actions.edit')}
          </button>
        )}
        {canDelete && (
          <Menu
            label={t('workspace:task.moreActions')}
            buttonContent={<MoreIcon />}
            buttonClassName={`${outlineButton} w-11 lg:w-10`}
            items={[{ key: 'delete', label: t('workspace:task.deleteTask'), danger: true, onSelect: onDelete }]}
          />
        )}
      </TopBar>

      <div className="flex flex-col gap-3">
        <h2 id={titleId} className="text-xl leading-[26px] font-bold text-body sm:text-2xl sm:leading-[30px]">
          <bdi>{task.title}</bdi>
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <StatusControl task={task} onMove={onMove} />
          {!canEdit && (
            <StateBadge label={t('workspace:board.viewOnly')}>{t('workspace:task.viewOnlyTaskHelp')}</StateBadge>
          )}
        </div>
      </div>

      <dl className="flex flex-col gap-4 rounded-card border border-line p-4 sm:flex-row sm:gap-6">
        <Detail label={t('workspace:task.assigneesLabel')}>
          <AvatarStack users={assignees} />
          <span className="min-w-0"><bdi>{assignees.map((user) => `${user.username}`).join(', ')}</bdi></span>
        </Detail>
        <Detail label={t('workspace:task.priorityLabel')}>{task.priority ? <PriorityBadge priority={task.priority} /> : t('workspace:task.noPriority')}</Detail>
        <Detail label={t('workspace:task.dueDateLabel')}>
          <span className={due.overdue ? 'inline-flex items-center gap-1 text-blocked' : ''}>
            {due.overdue && <OverdueIcon />}
            {/* One text run, so the date and "Overdue" stay on a line and wrap as words, not as columns. */}
            <span className="sm:whitespace-nowrap">
              {task.dueDate ? formatDueDate(task.dueDate) : t('workspace:task.noDueDate')}
              {due.overdue && <span className="font-medium whitespace-nowrap"> · {t('common:status.overdue')}</span>}
            </span>
          </span>
        </Detail>
      </dl>

      {task.status === 'IN_PROGRESS' && canEdit && <BlockedControl task={task} />}
      {task.isBlocked && !canEdit && (
        <Notice tone="warning">
          <span className="flex items-start gap-2">
            <span className="flex h-5 items-center text-blocked">
              <ErrorIcon />
            </span>
            <span>
              <strong className="font-semibold">{t('workspace:task.blockedLabel')}{task.blockedReason ? ':' : ''}</strong>
              {task.blockedReason ? ` ${task.blockedReason}` : ''}
            </span>
          </span>
        </Notice>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium text-body">{t('workspace:task.descriptionLabel')}</h3>
        <p className="text-sm leading-[21px] whitespace-pre-line text-muted"><bdi>{task.description || t('workspace:task.noDescription')}</bdi></p>
      </div>

      <TaskActivity task={task} />
    </div>
  )
}

function TaskEditForm({ task, titleId, eyebrow, members, onClose, onDone, registerCloseGuard }) {
  const { t } = useTranslation(['workspace', 'common'])
  const updateTask = useUpdateTask()
  const toast = useToast()
  const [values, setValues] = useState(() => taskValues(task))
  const [pendingLeave, setPendingLeave] = useState(null)
  const formRef = useRef(null)
  useFocusFirstError(formRef, updateTask.error)
  const { error, fieldsChanged } = useLiveFieldErrors(updateTask)
  const dirty = !sameValues(values, taskValues(task))

  // T1: closing the window or cancelling asks first when there are unsaved changes.
  function leave(next) {
    if (dirty) setPendingLeave(() => next)
    else next()
  }

  useEffect(() => {
    registerCloseGuard(leave)
    return () => registerCloseGuard(null)
  })

  function change(next) {
    fieldsChanged(changedFields(values, next))
    setValues(next)
  }

  function submit(event) {
    event.preventDefault()
    updateTask.mutate(
      { taskId: task.id, patch: values },
      {
        onSuccess: () => {
          toast(t('workspace:task.savedToast'))
          onDone()
        },
      },
    )
  }

  return (
    <form ref={formRef} onSubmit={submit} onKeyDown={submitOnCtrlEnter} noValidate className="flex flex-col gap-5">
      <TopBar eyebrow={eyebrow} onClose={() => leave(onClose)} />
      <h2 id={titleId} className="text-xl leading-[30px] font-bold text-body sm:text-2xl">
        {t('workspace:task.editTitle')}
      </h2>
      <TaskFields values={values} onChange={change} members={members} error={error} />
      {updateTask.isError && !updateTask.error.fieldErrors?.length && (
        <FieldError role="alert">{errorMessage(updateTask.error)}</FieldError>
      )}
      <div className="flex justify-end gap-3">
        <p aria-hidden="true" className="me-auto hidden self-center text-xs text-muted lg:block">
          {SAVE_SHORTCUT_HINT}
        </p>
        <Button variant="secondary" onClick={() => leave(onDone)}>
          {t('common:actions.cancel')}
        </Button>
        <Button type="submit" aria-keyshortcuts="Control+Enter Meta+Enter" loading={updateTask.isPending}>
          {t('common:actions.saveChanges')}
        </Button>
      </div>
      <DiscardChangesDialog
        open={Boolean(pendingLeave)}
        onKeep={() => setPendingLeave(null)}
        onDiscard={() => {
          const next = pendingLeave
          setPendingLeave(null)
          next()
        }}
      />
    </form>
  )
}

function TaskDetailsBody({ taskId, titleId, projectId, projectName, members, usernames, onClose, onMove, onReferenceInChat, registerCloseGuard }) {
  const { t } = useTranslation('workspace')
  const task = useTask(taskId)
  const [mode, setMode] = useState('view')
  const data = task.data

  if (task.isPending) return <LoadingState label={t('task.loading')} />
  if (task.isError) {
    return (
      <div className="flex flex-col gap-5">
        <TopBar eyebrow={t('task.eyebrowTask', { project: projectName })} onClose={onClose} />
        <h2 id={titleId} className="sr-only">
          {t('task.detailsSr')}
        </h2>
        <ErrorState title={t('task.openError')} message={errorMessage(task.error)} />
      </div>
    )
  }

  return (
    <>
      {mode === 'edit' ? (
        <TaskEditForm
          task={data}
          titleId={titleId}
          eyebrow={t('task.eyebrowEdit', { project: projectName })}
          members={members}
          onClose={onClose}
          onDone={() => setMode('view')}
          registerCloseGuard={registerCloseGuard}
        />
      ) : (
        <TaskView
          task={data}
          titleId={titleId}
          eyebrow={t('task.eyebrowTask', { project: projectName })}
          usernames={usernames}
          onClose={onClose}
          onEdit={() => setMode('edit')}
          onDelete={() => setMode('delete')}
          onMove={onMove}
          onReferenceInChat={onReferenceInChat}
        />
      )}
      <DeleteTaskDialog
        open={mode === 'delete'}
        task={data}
        projectId={projectId}
        onCancel={() => setMode('view')}
        onDeleted={onClose}
      />
    </>
  )
}

// US-14, US-15, US-16, US-17 and US-18 in a centred mini page (Figma: Task Details / Modal).
// The end side stays free for project chat. The body is keyed by task so a newly
// opened task always starts in view mode.
export default function TaskDetails({ taskId, onClose, ...props }) {
  const titleId = useId()
  // The edit form sets this so Esc and the backdrop also ask before discarding changes.
  const closeGuard = useRef(null)
  const requestClose = () => (closeGuard.current ? closeGuard.current(onClose) : onClose())
  const registerCloseGuard = (guard) => {
    closeGuard.current = guard
  }
  return (
    <Dialog open={Boolean(taskId)} onClose={requestClose} variant="panel" labelledBy={titleId}>
      {taskId && (
        <TaskDetailsBody key={taskId} taskId={taskId} titleId={titleId} onClose={onClose} registerCloseGuard={registerCloseGuard} {...props} />
      )}
    </Dialog>
  )
}
