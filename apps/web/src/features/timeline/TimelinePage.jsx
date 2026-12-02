import { Link, useOutletContext } from 'react-router'
import { errorMessage } from '../../api/errors.js'
import { useTasks } from '../../api/hooks.js'
import { useDocumentTitle } from '../../app/pageMeta.js'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx'
import Agenda from './Agenda.jsx'
import { buildTimeline, timelineList } from './timelineData.js'
import { useAssignees } from './useAssignees.js'

// US-29: dated tasks in date order as an agenda, with today marked. Tasks without a due date are
// not shown. Reads the tasks the board already loads.
export default function TimelinePage() {
  const { project } = useOutletContext()
  const tasks = useTasks(project.id)
  useDocumentTitle('Timeline', project.name)

  return (
    <section className="flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-title font-bold text-body">Timeline</h1>
        <p className="text-sm text-muted">Tasks with a due date, in date order.</p>
      </div>

      {tasks.isPending && <LoadingState label="Loading the timeline" />}
      {tasks.isError && (
        <ErrorState title="The timeline could not be loaded" message={errorMessage(tasks.error)} onRetry={() => tasks.refetch()} />
      )}
      {tasks.data && <TimelineBody projectId={project.id} tasks={tasks.data} />}
    </section>
  )
}

function TimelineBody({ projectId, tasks }) {
  const timeline = buildTimeline({ tasks })
  const assignees = useAssignees(projectId)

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
    <div className="flex flex-col gap-4">
      <Agenda projectId={projectId} months={timelineList({ tasks })} today={timeline.today} assignees={assignees} />
      {timeline.undatedCount > 0 && (
        <p className="text-sm text-muted">
          {timeline.undatedCount} {timeline.undatedCount === 1 ? 'task has' : 'tasks have'} no due date, so{' '}
          {timeline.undatedCount === 1 ? 'it is' : 'they are'} not shown.
        </p>
      )}
    </div>
  )
}
