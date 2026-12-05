import i18n, { getLocale } from '../../i18n/index.js'
import { formatDueDate, formatShortDate, priorityLabel, statusLabel, taskAccessLabel } from '../../lib/domain.js'
import { formatClock, formatFullDayHeading } from '../../lib/format.js'

const t = (key, opts) => i18n.t(`features:activity.${key}`, opts)

function list(names) {
  if (names.length <= 1) return names.join('')
  const sep = getLocale() === 'ar' ? '، ' : ', '
  const conj = getLocale() === 'ar' ? ' و' : ` ${t('and')} `
  return `${names.slice(0, -1).join(sep)}${conj}${names.at(-1)}`
}

function fieldValue(field, value) {
  if (field === 'priority') return priorityLabel(value)
  if (field === 'dueDate' || field === 'startDate' || field === 'endDate') return value ? formatDueDate(value) : t('noDate')
  if (field === 'phase') return value ? `“${value}”` : t('noPhase')
  return value ? `“${value}”` : t('nothing')
}

// One line per change in an edit, for example "Priority: Low to High".
export function changeLines(changes = []) {
  return changes.map((change) => {
    if (change.field === 'description') return t('changedDescription')
    if (change.field === 'isBlocked') return change.to ? t('flaggedBlocked') : t('clearedBlocked')
    if (change.field === 'assignees') {
      const parts = []
      if (change.added.length) parts.push(t('assigneesAdded', { names: list(change.added) }))
      if (change.removed.length) parts.push(t('assigneesRemoved', { names: list(change.removed) }))
      return t('assigneesLine', { parts: parts.join(', ') })
    }
    if (change.field === 'name') {
      return t('fieldChange', { field: t('fields.name'), from: `“${change.from}”`, to: `“${change.to}”` })
    }
    const fieldKey = `features:activity.fields.${change.field}`
    const fieldName = i18n.exists(fieldKey) ? i18n.t(fieldKey) : change.field.charAt(0).toUpperCase() + change.field.slice(1)
    return t('fieldChange', {
      field: fieldName,
      from: fieldValue(change.field, change.from),
      to: fieldValue(change.field, change.to),
    })
  })
}

// US-20: a move names the columns as they were called then; older entries only have statuses.
const fromPlace = (details) => details.fromColumn ?? statusLabel(details.from)
const toPlace = (details) => details.toColumn ?? statusLabel(details.to)

// The sentence for one log entry: before and after go around the task title, and more holds
// extra lines shown under it.
export function describeActivity(event) {
  const details = event.details ?? {}
  switch (event.type) {
    case 'PROJECT_CREATED':
      return { before: t('projectCreated'), after: '', more: [] }
    case 'PROJECT_ARCHIVED':
      return { before: t('projectArchived'), after: '', more: [] }
    case 'PROJECT_RESTORED':
      return { before: t('projectRestored'), after: '', more: [] }
    case 'PROJECT_UPDATED':
      return { before: t('projectUpdated'), after: '', more: changeLines(details.changes) }
    case 'TASK_CREATED':
      return {
        before: details.imported ? t('taskImported') : t('taskCreated'),
        after: details.assignees?.length ? t('andAssigned', { names: list(details.assignees) }) : '',
        more: [],
      }
    case 'TASK_UPDATED':
      return { before: t('taskUpdated'), after: '', more: changeLines(details.changes) }
    case 'TASK_MOVED':
      return { before: t('taskMoved'), after: t('fromTo', { from: fromPlace(details), to: toPlace(details) }), more: [] }
    case 'TASK_DELETED':
      return { before: t('taskDeleted'), after: details.status ? t('fromStatus', { status: statusLabel(details.status) }) : '', more: [] }
    // US-20: phases belong to the project, so the sentence names the phase instead of a task.
    case 'PHASE_CREATED':
      return {
        before: t('phaseCreated', { name: details.name }),
        after: '',
        more: details.startDate && details.endDate ? [t('dateRange', { start: formatDueDate(details.startDate), end: formatDueDate(details.endDate) })] : [],
      }
    case 'PHASE_UPDATED':
      return { before: t('phaseUpdated', { name: details.name }), after: '', more: changeLines(details.changes) }
    case 'PHASE_DELETED':
      return { before: t('phaseDeleted', { name: details.name }), after: '', more: [t('phaseDeletedNote')] }
    // US-20: board columns belong to the project, so the sentence names the column.
    case 'COLUMN_ADDED':
      return { before: t('columnAdded', { name: details.name }), after: '', more: [] }
    case 'COLUMN_UPDATED':
      return { before: t('columnUpdated', { name: details.name }), after: '', more: changeLines(details.changes) }
    case 'COLUMN_MOVED':
      return { before: t('columnMoved', { name: details.name }), after: '', more: [t('columnPlace', { from: details.from, to: details.to })] }
    case 'COLUMN_DELETED':
      return { before: t('columnDeleted', { name: details.name }), after: '', more: [] }
    case 'MEMBER_INVITED':
      return { before: t('memberInvited', { username: details.username }), after: '', more: [] }
    case 'INVITATION_CANCELLED':
      return { before: t('invitationCancelled', { username: details.username }), after: '', more: [] }
    case 'INVITATION_DECLINED':
      return { before: t('invitationDeclined'), after: '', more: [] }
    case 'MEMBER_JOINED':
      return { before: t('memberJoined'), after: '', more: [] }
    case 'MEMBER_ACCESS_CHANGED':
      return {
        before: t('memberAccessChanged', {
          username: details.username,
          from: taskAccessLabel(details.from),
          to: taskAccessLabel(details.to),
        }),
        after: '',
        more: [],
      }
    case 'MEMBER_REMOVED':
      return { before: t('memberRemoved', { username: details.username }), after: '', more: [] }
    case 'MEMBER_LEFT':
      return { before: t('memberLeft'), after: '', more: [] }
    default:
      return { before: t('madeChange'), after: '', more: [] }
  }
}

// The same entry inside one task's details, where the task itself is "it" (Figma: Task details / Activity).
export function describeTaskActivity(event) {
  const details = event.details ?? {}
  switch (event.type) {
    case 'TASK_CREATED':
      return {
        text: `${details.imported ? t('taskActionImported') : t('taskActionCreated')}${
          details.assignees?.length ? ` ${t('andAssigned', { names: list(details.assignees) })}` : ''
        }`,
        more: [],
      }
    case 'TASK_MOVED':
      return { text: t('taskActionMoved', { from: fromPlace(details), to: toPlace(details) }), more: [] }
    case 'TASK_UPDATED': {
      const lines = changeLines(details.changes)
      return lines.length === 1 ? { text: lowerFirst(lines[0]), more: [] } : { text: t('taskActionEdited'), more: lines }
    }
    case 'TASK_DELETED':
      return { text: t('taskActionDeleted'), more: [] }
    default:
      return { text: describeActivity(event).before, more: [] }
  }
}

function lowerFirst(text) {
  if (getLocale() === 'ar') return text
  // "Flagged as blocked" reads as "flagged as blocked"; field names keep a colon form.
  return text.charAt(0).toLowerCase() + text.slice(1)
}

export function dayLabel(date, now = new Date()) {
  const start = (value) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime()
  const diff = Math.round((start(now) - start(date)) / 86_400_000)
  if (diff === 0) return i18n.t('common:time.today')
  if (diff === 1) return i18n.t('common:time.yesterday')
  return formatFullDayHeading(date)
}

// "Today, 09:12", "Yesterday, 16:40" or "5 Oct" (Figma R46).
export function activityTime(value, now = new Date()) {
  const date = new Date(value)
  const start = (v) => new Date(v.getFullYear(), v.getMonth(), v.getDate()).getTime()
  const diff = Math.round((start(now) - start(date)) / 86_400_000)
  if (diff === 0 || diff === 1) return `${dayLabel(date, now)}, ${formatClock(date)}`
  return formatShortDate(value)
}
