import i18n, { getLocale } from '../../i18n/index.js'
import { dateFromToday, formatDueDate, statusLabel } from '../../lib/domain.js'
import { dateLocale, formatMonthShort } from '../../lib/format.js'

// US-29: turns the board's dated tasks into what the Timeline draws.
// Dates are calendar days (YYYY-MM-DD), compared as whole days so nothing shifts by a time zone.

const DAY_MS = 86_400_000
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export function dayNumber(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return Date.UTC(year, month - 1, day) / DAY_MS
}

function keyFromDayNumber(number) {
  return new Date(number * DAY_MS).toISOString().slice(0, 10)
}

function monthStart(dateKey) {
  return `${dateKey.slice(0, 7)}-01`
}

function monthEnd(dateKey) {
  const [year, month] = dateKey.split('-').map(Number)
  return keyFromDayNumber(Date.UTC(year, month, 1) / DAY_MS - 1)
}

export function monthHeading(dateKey) {
  const [year, month] = dateKey.split('-').map(Number)
  if (getLocale() === 'ar') {
    return new Intl.DateTimeFormat(dateLocale('ar'), { month: 'long', year: 'numeric' }).format(
      new Date(year, month - 1, 1),
    )
  }
  return `${MONTH_NAMES[month - 1]} ${year}`
}

export function isOverdue(task, today) {
  return Boolean(task.dueDate) && task.dueDate < today && task.status !== 'DONE'
}

function byDueDate(a, b) {
  return a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title)
}

// The dated tasks in due date order. Tasks without a due date are left out of the timeline
// (US-29 AC2) and only counted, so the page can say how many are hidden.
export function buildTimeline({ tasks = [], now = new Date() }) {
  const today = dateFromToday(0, now)
  const dated = tasks.filter((task) => task.dueDate).sort(byDueDate)
  const undatedCount = tasks.length - dated.length

  // The range covers every dated task and today, widened to whole months.
  const keys = [today, ...dated.map((task) => task.dueDate)]
  const first = keys.reduce((min, key) => (key < min ? key : min))
  const last = keys.reduce((max, key) => (key > max ? key : max))
  const start = monthStart(first)
  const end = monthEnd(last)
  const startDay = dayNumber(start)
  const totalDays = dayNumber(end) - startDay + 1

  const months = []
  for (let key = start; key <= end; key = keyFromDayNumber(dayNumber(monthEnd(key)) + 1)) {
    const [year, month] = key.split('-').map(Number)
    const from = dayNumber(key) - startDay
    const days = dayNumber(monthEnd(key)) - dayNumber(key) + 1
    months.push({
      key: key.slice(0, 7),
      label: formatMonthShort(new Date(year, month - 1, 1)),
      year: month === 1 || months.length === 0 ? year : null,
      left: (from / totalDays) * 100,
      width: (days / totalDays) * 100,
    })
  }

  return {
    today,
    tasks: dated,
    undatedCount,
    datedCount: dated.length,
    months,
    isEmpty: dated.length === 0,
    // Start edge of a day as a percentage of the track; `middle` puts a marker in the day's centre.
    position: (dateKey, { middle = false } = {}) => ((dayNumber(dateKey) - startDay + (middle ? 0.5 : 0)) / totalDays) * 100,
    span: (startDate, endDate) => ((dayNumber(endDate) - dayNumber(startDate) + 1) / totalDays) * 100,
  }
}

// The list view: dated tasks in date order, with today's place marked, grouped by month.
export function timelineList({ tasks = [], now = new Date() }) {
  const today = dateFromToday(0, now)
  const items = tasks
    .filter((task) => task.dueDate)
    .sort(byDueDate)
    .map((task) => ({ kind: 'task', id: task.id, date: task.dueDate, task }))

  // Today goes before the first item dated after it, so items due today stay above the line.
  const withToday = []
  let placed = false
  for (const item of items) {
    if (!placed && item.date > today) {
      withToday.push({ kind: 'today', id: 'today', date: today })
      placed = true
    }
    withToday.push(item)
  }
  if (!placed) withToday.push({ kind: 'today', id: 'today', date: today })

  const months = []
  for (const item of withToday) {
    const key = item.date.slice(0, 7)
    if (months.at(-1)?.key !== key) months.push({ key, heading: monthHeading(item.date), items: [] })
    months.at(-1).items.push(item)
  }
  return months
}

// The accessible name of a task on the Timeline and the Overview.
export function taskLabel(task, today) {
  const late = isOverdue(task, today)
  return i18n.t('features:timeline.taskAria', {
    title: task.title,
    date: formatDueDate(task.dueDate),
    status: statusLabel(task.status),
    blocked: task.isBlocked ? i18n.t('features:timeline.blockedAria') : '',
    overdue: late ? i18n.t('features:timeline.overdueAria') : '',
  })
}
