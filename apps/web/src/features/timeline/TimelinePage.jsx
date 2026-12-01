import { useId, useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router'
import { errorMessage } from '../../api/errors.js'
import { useTasks } from '../../api/hooks.js'
import { useDocumentTitle } from '../../app/pageMeta.js'
import StatusIcon from '../../components/StatusIcon.jsx'
import SegmentedControl from '../../components/ui/SegmentedControl.jsx'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx'
import { formatDueDate, statusLabel } from '../../lib/domain.js'
import { buildTimeline, isOverdue, timelineList } from './timelineData.js'

const VIEWS = [
  ['timeline', 'Timeline'],
  ['list', 'List'],
]

// Phones start on the list: a scale of months does not fit 375px (UI/UX guidelines).
function defaultView() {
  if (typeof window === 'undefined' || !window.matchMedia) return 'timeline'
  return window.matchMedia('(min-width: 1024px)').matches ? 'timeline' : 'list'
}

// US-29: dated tasks in date order with a marker for today. Tasks without a due date are not
// shown. Reads the tasks the board already loads.
export default function TimelinePage() {
  const { project } = useOutletContext()
  const tasks = useTasks(project.id)
  const [params, setParams] = useSearchParams()
  const [fallbackView] = useState(defaultView)
  const view = params.get('view') === 'list' || params.get('view') === 'timeline' ? params.get('view') : fallbackView
  useDocumentTitle('Timeline', project.name)

  function chooseView(next) {
    setParams(
      (current) => {
        const updated = new URLSearchParams(current)
        updated.set('view', next)
        return updated
      },
      { replace: true },
    )
  }


  return (
    <section className="flex w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-title font-bold text-body">Timeline</h1>
          <p className="text-sm text-muted">Tasks with a due date, in date order.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl label="View" options={VIEWS} value={view} onChange={chooseView} />
        </div>
      </div>

      {tasks.isPending && <LoadingState label="Loading the timeline" />}
      {tasks.isError && (
        <ErrorState title="The timeline could not be loaded" message={errorMessage(tasks.error)} onRetry={() => tasks.refetch()} />
      )}
      {tasks.data && <TimelineBody projectId={project.id} tasks={tasks.data} view={view} />}
    </section>
  )
}

function TimelineBody({ projectId, tasks, view }) {
  const timeline = buildTimeline({ tasks })

  if (timeline.isEmpty) {
    return (
      <EmptyState
        title="Nothing on the timeline yet"
        action={
          <Link
            to={`/projects/${projectId}/board`}
            className="inline-flex min-h-11 items-center rounded-control border border-line bg-white px-[18px] text-label font-medium text-heading hover:bg-surface"
          >
            Open the board
          </Link>
        }
      >
        Tasks appear here once they have a due date.
      </EmptyState>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {view === 'timeline' ? (
        <TimelineChart projectId={projectId} timeline={timeline} />
      ) : (
        <TimelineList projectId={projectId} months={timelineList({ tasks })} />
      )}
      {timeline.undatedCount > 0 && (
        <p className="text-sm text-muted">
          {timeline.undatedCount} {timeline.undatedCount === 1 ? 'task has' : 'tasks have'} no due date, so{' '}
          {timeline.undatedCount === 1 ? 'it is' : 'they are'} not shown.
        </p>
      )}
    </div>
  )
}

function taskLabel(task, today) {
  const late = isOverdue(task, today)
  return `${task.title}, due ${formatDueDate(task.dueDate)}, ${statusLabel(task.status)}${task.isBlocked ? ', blocked' : ''}${late ? ', overdue' : ''}`
}

function LateTag() {
  return <span className="shrink-0 rounded-full bg-priority-high-bg px-2 py-0.5 text-xs font-medium text-priority-high-text">Overdue</span>
}

// The visual timeline: a label column and a track with a month scale. Tasks are diamonds on their
// due date, one row each, so labels never overlap. The track scrolls
// sideways when the window is narrow; the labels stay put.
function TimelineChart({ projectId, timeline }) {
  const titleId = useId()
  const todayLeft = timeline.position(timeline.today, { middle: true })
  // Each month gets at least 8rem; on a wide window the track grows to fill the card.
  const columns = `minmax(14rem, 20rem) minmax(${Math.max(timeline.months.length * 8, 32)}rem, 1fr)`

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white">
      <p id={titleId} className="sr-only">
        Timeline from {timeline.months[0].label} to {timeline.months.at(-1).label}. Today is {formatDueDate(timeline.today)}.
      </p>
      <div className="overflow-x-auto" role="region" aria-labelledby={titleId} tabIndex={0}>
        <div className="grid w-full min-w-fit" style={{ gridTemplateColumns: columns }}>
          {/* Month scale */}
          <div className="sticky left-0 z-20 border-b border-line bg-white px-4 py-2.5 text-xs font-semibold tracking-wide text-muted uppercase">
            Task
          </div>
          <div className="relative h-10 border-b border-line" aria-hidden="true">
            {timeline.months.map((month) => (
              <span
                key={month.key}
                className="absolute inset-y-0 flex items-center border-l border-line pl-2 text-xs font-medium text-muted"
                style={{ left: `${month.left}%`, width: `${month.width}%` }}
              >
                {month.label}
                {month.year && <span className="ml-1 font-normal">{month.year}</span>}
              </span>
            ))}
            <span
              className="absolute top-1 -translate-x-1/2 rounded-full bg-attention px-2 py-0.5 text-[11px] font-semibold text-white"
              style={{ left: `${todayLeft}%` }}
            >
              Today
            </span>
          </div>

          {timeline.tasks.map((task) => (
            <TaskRow key={task.id} projectId={projectId} task={task} late={isOverdue(task, timeline.today)} timeline={timeline} />
          ))}
        </div>
      </div>
    </div>
  )
}

// Month lines and the today line behind each row's track.
function TrackBackground({ timeline }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0">
      {timeline.months.map((month) => (
        <span key={month.key} className="absolute inset-y-0 border-l border-line/70" style={{ left: `${month.left}%` }} />
      ))}
      <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-attention/70" style={{ left: `${timeline.position(timeline.today, { middle: true })}%` }} />
    </span>
  )
}

function TaskRow({ projectId, task, late, timeline }) {
  const left = timeline.position(task.dueDate, { middle: true })
  const status = task.isBlocked ? 'BLOCKED' : task.status
  return (
    <>
      <div className="sticky left-0 z-10 border-b border-line bg-white">
        <Link
          to={`/projects/${projectId}/board?task=${task.id}`}
          aria-label={taskLabel(task, timeline.today)}
          className="row-hover flex min-h-11 items-center gap-2 py-2 pr-3 pl-4 text-sm text-body"
        >
          <StatusIcon status={status} />
          <span className="min-w-0 flex-1 truncate" title={task.title}>
            {task.title}
          </span>
        </Link>
      </div>
      <div className="relative min-h-11 border-b border-line" aria-hidden="true">
        <TrackBackground timeline={timeline} />
        <span
          className={`absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px] ${
            task.status === 'DONE' ? 'bg-status-done' : late ? 'bg-blocked' : 'bg-action'
          }`}
          style={{ left: `${left}%` }}
        />
        <span
          className={`absolute top-1/2 -translate-y-1/2 pl-3 text-xs whitespace-nowrap ${late ? 'font-medium text-blocked' : 'text-muted'}`}
          style={{ left: `${left}%` }}
        >
          {late ? 'Overdue · ' : task.status === 'DONE' ? 'Done · ' : ''}
          {formatDueDate(task.dueDate, { short: true })}
        </span>
      </div>
    </>
  )
}

// The list view: one date order, grouped by month, with a line where today falls.
function TimelineList({ projectId, months }) {
  const today = months.flatMap((month) => month.items).find((item) => item.kind === 'today')?.date
  return (
    <div className="flex flex-col gap-5">
      {months.map((month) => (
        <section key={month.key} aria-labelledby={`timeline-month-${month.key}`} className="flex flex-col gap-2">
          <h2 id={`timeline-month-${month.key}`} className="text-xs font-semibold tracking-wide text-muted uppercase">
            {month.heading}
          </h2>
          <ol className="list-enter flex flex-col gap-2">
            {month.items.map((item) => (
              <ListItem key={`${item.kind}-${item.id}`} projectId={projectId} item={item} today={today} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}

function ListItem({ projectId, item, today }) {
  if (item.kind === 'today') {
    return (
      <li className="flex items-center gap-3 py-1" aria-label={`Today, ${formatDueDate(item.date)}`}>
        <span aria-hidden="true" className="rounded-full bg-attention px-2.5 py-0.5 text-xs font-semibold text-white">
          Today · {formatDueDate(item.date, { short: true })}
        </span>
        <span aria-hidden="true" className="h-0.5 flex-1 rounded-full bg-attention/60" />
      </li>
    )
  }
  const { task } = item
  const late = isOverdue(task, today)
  const status = task.isBlocked ? 'BLOCKED' : task.status
  return (
    <li>
      <Link
        to={`/projects/${projectId}/board?task=${task.id}`}
        aria-label={taskLabel(task, today)}
        className="card-lift flex items-center gap-3 rounded-[10px] border border-line bg-white px-3 py-2.5 transition-colors hover:bg-nav-active"
      >
        <span className={`w-14 shrink-0 text-xs font-medium ${late ? 'text-blocked' : 'text-muted'}`}>{formatDueDate(task.dueDate, { short: true })}</span>
        <StatusIcon status={status} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-medium break-words text-body">{task.title}</span>
          <span className="truncate text-xs text-muted">{statusLabel(task.status)}</span>
        </span>
        {late && <LateTag />}
      </Link>
    </li>
  )
}
