import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { AvatarStack } from '../../components/Avatar.jsx'
import StatusIcon from '../../components/StatusIcon.jsx'
import { formatDueDate, statusLabel } from '../../lib/domain.js'
import { dateLocale, formatMonthShort } from '../../lib/format.js'
import { dayNumber, isOverdue, taskLabel } from './timelineData.js'

const DAY_MS = 86_400_000

function weekday(dateKey) {
  return new Intl.DateTimeFormat(dateLocale(), { weekday: 'short', timeZone: 'UTC' }).format(
    new Date(dayNumber(dateKey) * DAY_MS),
  )
}

// Consecutive items of one month (from timelineList) as days: { date, isToday, tasks }.
function daysOf(items) {
  const days = []
  for (const item of items) {
    if (days.at(-1)?.date !== item.date) days.push({ date: item.date, isToday: false, tasks: [] })
    if (item.kind === 'today') days.at(-1).isToday = true
    else days.at(-1).tasks.push(item.task)
  }
  return days
}

// US-29: the Timeline as an agenda. A line runs down through the dates, each date lists its tasks
// beside it, and today sits on the line. Every task opens its details. `assignees(task)` gives
// the avatars. `compact` is the Overview card: no month headings, smaller cards.
export default function Agenda({ projectId, months, today, assignees, compact = false }) {
  return (
    <div className="flex flex-col gap-4">
      {months.map((month) => (
        <section key={month.key} aria-labelledby={compact ? undefined : `agenda-${month.key}`} className="flex flex-col gap-1">
          {!compact && (
            <h2 id={`agenda-${month.key}`} className="ps-[6.5rem] text-xs font-semibold tracking-wide text-muted uppercase">
              {month.heading}
            </h2>
          )}
          <ol className="relative flex flex-col">
            <span aria-hidden="true" className="absolute top-3 bottom-3 start-[5rem] w-px bg-line" />
            {daysOf(month.items).map((day) => (
              <Day key={day.date} projectId={projectId} day={day} today={today} assignees={assignees} compact={compact} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}

function Day({ projectId, day, today, assignees, compact }) {
  const { t } = useTranslation('features')
  const [year, month, date] = day.date.split('-').map(Number)
  const past = day.date < today
  return (
    <li className={`relative flex gap-8 ${compact ? 'py-1' : 'py-1.5'}`} aria-label={day.isToday ? t('timeline.todayAria', { date: formatDueDate(today) }) : undefined}>
      <span
        className={`w-16 shrink-0 pt-2 text-end leading-tight ${day.isToday ? 'text-attention' : past ? 'text-muted' : 'text-heading'}`}
        aria-hidden={day.isToday ? 'true' : undefined}
      >
        <span className="block text-[11px] font-semibold tracking-wide uppercase">{day.isToday ? t('timeline.today') : weekday(day.date)}</span>
        <span className="block text-sm font-semibold">
          {date} {formatMonthShort(new Date(year, month - 1, date))}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={`absolute top-[1.1rem] start-[5rem] -translate-x-1/2 rtl:translate-x-1/2 rounded-full ring-4 ring-surface ${
          day.isToday ? 'size-3 bg-attention' : past ? 'size-2.5 bg-surface-supporting' : 'size-2.5 bg-action'
        }`}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        {day.tasks.length === 0 && <span className="pt-2 text-sm text-muted">{t('timeline.nothingDueToday')}</span>}
        {day.tasks.map((task) => (
          <AgendaTask key={task.id} projectId={projectId} task={task} today={today} users={assignees(task)} compact={compact} />
        ))}
      </span>
    </li>
  )
}

function AgendaTask({ projectId, task, today, users, compact }) {
  const { t } = useTranslation('features')
  const late = isOverdue(task, today)
  return (
    <Link
      to={`/projects/${projectId}/board?task=${task.id}`}
      aria-label={taskLabel(task, today)}
      className={`card-lift flex items-center gap-3 rounded-[10px] border bg-white px-3 transition-colors hover:bg-nav-active ${
        compact ? 'py-2' : 'py-2.5'
      } ${late ? 'border-blocked/35' : 'border-line'} ${task.status === 'DONE' ? 'opacity-70' : ''}`}
    >
      <StatusIcon status={task.isBlocked ? 'BLOCKED' : task.status} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 text-sm font-medium break-words text-body"><bdi>{task.title}</bdi></span>
        <span className={`truncate text-xs ${late ? 'font-medium text-blocked' : 'text-muted'}`}>
          {late ? t('timeline.overduePrefix') : ''}
          {statusLabel(task.status)}
          {task.isBlocked ? t('timeline.blockedSuffix') : ''}
        </span>
      </span>
      {users.length > 0 && <AvatarStack users={users} max={2} />}
    </Link>
  )
}
