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
  return PRIORITIES.find((priority) => priority.value === value)?.label ?? 'None'
}

export const TASK_ACCESS = [
  { value: 'VIEW_ONLY', label: 'View tasks only', help: 'Can read tasks but not change them.' },
  { value: 'EDIT_ASSIGNED', label: 'Edit assigned tasks', help: 'Can edit and move the tasks assigned to them.' },
  { value: 'EDIT_ALL', label: 'Edit all tasks', help: 'Can create, edit, move and delete any task.' },
]

export function taskAccessLabel(value) {
  return TASK_ACCESS.find((access) => access.value === value)?.label ?? value
}

export function roleLabel(role) {
  return role === 'OWNER' ? 'Owner' : 'Member'
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Due dates are calendar dates (YYYY-MM-DD), so they are read as plain parts to avoid a day shift.
// Months are spelled as in Figma ("20 Sep"); Intl's en-GB gives "Sept".
export function formatDueDate(value, { short = false } = {}) {
  if (!value) return ''
  const [year, month, day] = value.split('-').map(Number)
  const date = `${day} ${MONTHS[month - 1]}`
  return short ? date : `${date} ${year}`
}

// A moment as a short day and month in the viewer's time zone: "6 Oct".
export function formatShortDate(value) {
  if (!value) return ''
  const date = new Date(value)
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`
}

// A moment with its time: "28 Sep, 07:30".
export function formatTimestamp(value) {
  if (!value) return ''
  const date = new Date(value)
  const clock = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  // Built by hand because en-GB writes September as "Sept".
  return `${formatShortDate(value)}, ${clock}`
}

function dayStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

// Notification times as in Figma: "2m", "5m", "1h" in the desktop list, and
// "08:15", "Yesterday" or "3 Oct" on the mobile page.
export function notificationTime(value, now = new Date()) {
  const date = new Date(value)
  const minutes = Math.max(0, Math.floor((now - date) / 60_000))
  const days = Math.round((dayStart(now) - dayStart(date)) / 86_400_000)
  const clock = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  const dayLabel = days === 0 ? clock : days === 1 ? 'Yesterday' : `${date.getDate()} ${MONTHS[date.getMonth()]}`
  let short
  if (minutes < 1) short = 'now'
  else if (minutes < 60) short = `${minutes}m`
  else if (minutes < 24 * 60) short = `${Math.floor(minutes / 60)}h`
  else short = days === 1 ? '1d' : `${date.getDate()} ${MONTHS[date.getMonth()]}`
  return { short, long: dayLabel }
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
  if (dueDate === today) return { text: 'Due today', overdue: false }
  const overdue = dueDate < today && status !== 'DONE'
  const date = formatDueDate(dueDate, { short: true })
  return { text: overdue ? `Overdue · ${date}` : `Due ${date}`, overdue }
}

// The longest description or blocked reason the API accepts (review M12).
export const MAX_TEXT_LENGTH = 5000
