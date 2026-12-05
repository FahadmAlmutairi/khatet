import i18n from '../i18n/index.js'
import {
  formatCalendarDate,
  formatDayAndTime,
  formatRelativeNotification,
  formatShortDateValue,
} from './format.js'

// Enum values from docs/data-model.md with the labels the interface shows.

export const STATUSES = [
  { value: 'BACKLOG', label: 'Backlog' },
  { value: 'TODO', label: 'To Do' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'READY_FOR_REVIEW', label: 'Ready for Review' },
  { value: 'DONE', label: 'Done' },
]

export const ACTIVE_STATUSES = STATUSES.filter((status) => status.value !== 'BACKLOG')

export function statusLabel(value) {
  const key = `common:status.${value}`
  if (i18n.exists(key)) return i18n.t(key)
  return STATUSES.find((status) => status.value === value)?.label ?? value
}

// US-20: the board lane a task sits in. A task in a column the owner added has status
// IN_PROGRESS and that column's ID (docs/api-contract.md, Board movement contract), so its
// lane is the column ID; every other task's lane is its status.
export function laneOf(task) {
  return task.columnId ?? task.status
}

export function isStatusLane(lane) {
  return STATUSES.some((status) => status.value === lane)
}

// The task fields a lane stands for, and the move request body that sends a task there.
export function laneFields(lane) {
  return isStatusLane(lane) ? { status: lane, columnId: null } : { status: 'IN_PROGRESS', columnId: lane }
}

export function laneBody(lane) {
  return isStatusLane(lane) ? { status: lane } : { columnId: lane }
}

export const PRIORITIES = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
]

export function priorityLabel(value) {
  if (!value) return i18n.t('common:priority.NONE')
  const key = `common:priority.${value}`
  if (i18n.exists(key)) return i18n.t(key)
  return PRIORITIES.find((priority) => priority.value === value)?.label ?? i18n.t('common:priority.NONE')
}

export const TASK_ACCESS = [
  { value: 'VIEW_ONLY', label: 'View tasks only', help: 'Can read tasks but not change them.' },
  { value: 'EDIT_ASSIGNED', label: 'Edit assigned tasks', help: 'Can edit and move the tasks assigned to them.' },
  { value: 'EDIT_ALL', label: 'Edit all tasks', help: 'Can create, edit, move and delete any task.' },
]

export function taskAccessLabel(value) {
  const key = `common:taskAccess.${value}`
  if (i18n.exists(key)) return i18n.t(key)
  return TASK_ACCESS.find((access) => access.value === value)?.label ?? value
}

export function taskAccessHelp(value) {
  const key = `common:taskAccess.${value}_help`
  if (i18n.exists(key)) return i18n.t(key)
  return TASK_ACCESS.find((access) => access.value === value)?.help ?? ''
}

export function roleLabel(role) {
  return role === 'OWNER' ? i18n.t('common:role.OWNER') : i18n.t('common:role.MEMBER')
}

// Due dates are calendar dates (YYYY-MM-DD), so they are read as plain parts to avoid a day shift.
export function formatDueDate(value, { short = false } = {}) {
  return formatCalendarDate(value, { short })
}

// A moment as a short day and month in the viewer's time zone: "6 Oct".
export function formatShortDate(value) {
  return formatShortDateValue(value)
}

// A moment with its time: "28 Sep, 07:30".
export function formatTimestamp(value) {
  return formatDayAndTime(value)
}

// Notification times as in Figma: "2m", "5m", "1h" in the desktop list, and
// "08:15", "Yesterday" or "3 Oct" on the mobile page.
export function notificationTime(value, now = new Date()) {
  return formatRelativeNotification(value, now)
}

function todayKey(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

// A date a number of days from today in the viewer's time zone, as YYYY-MM-DD (T5).
export function dateFromToday(days, now = new Date()) {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days)
  return todayKey(date)
}

// The due line on a board card: "Due 20 Sep" or "Due today". Without a due date it is null and the
// card shows no due line (US-21 AC2, BRD-02: the due date appears only when set).
// A past due date on an unfinished task reads "Overdue · 20 Sep", so it is not shown by colour alone.
export function dueLine(dueDate, status, now = new Date()) {
  if (!dueDate) return null
  const today = todayKey(now)
  if (dueDate === today) return { text: i18n.t('common:time.dueToday'), overdue: false }
  const overdue = dueDate < today && status !== 'DONE'
  const date = formatDueDate(dueDate, { short: true })
  return {
    text: overdue ? i18n.t('common:time.overdueOn', { date }) : i18n.t('common:time.dueOn', { date }),
    overdue,
  }
}

// The longest description or blocked reason the API accepts (review M12).
export const MAX_TEXT_LENGTH = 5000
