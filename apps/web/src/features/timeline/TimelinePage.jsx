import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation('features')
  const { project } = useOutletContext()
  const tasks = useTasks(project.id)
  useDocumentTitle(t('timeline.title'), project.name)

  return (
    <section className="flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-title font-bold text-body">{t('timeline.title')}</h1>
        <p className="text-sm text-muted">{t('timeline.subtitle')}</p>
      </div>

      {tasks.isPending && <LoadingState label={t('timeline.loading')} />}
      {tasks.isError && (
        <ErrorState title={t('timeline.loadError')} message={errorMessage(tasks.error)} onRetry={() => tasks.refetch()} />
      )}
      {tasks.data && <TimelineBody projectId={project.id} tasks={tasks.data} />}
    </section>
  )
}

function TimelineBody({ projectId, tasks }) {
  const { t } = useTranslation('features')
  const timeline = buildTimeline({ tasks })
  const assignees = useAssignees(projectId)

  if (timeline.isEmpty) {
    return (
      <EmptyState
        title={t('timeline.emptyTitle')}
        action={
          <Link
            to={`/projects/${projectId}/board`}
            className="inline-flex min-h-11 items-center rounded-control border border-line bg-white px-[18px] text-label font-medium text-heading hover:bg-surface"
          >
            {t('timeline.openBoard')}
          </Link>
        }
      >
        {t('timeline.emptyBody')}
      </EmptyState>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <Agenda projectId={projectId} months={timelineList({ tasks })} today={timeline.today} assignees={assignees} />
      {timeline.undatedCount > 0 && (
        <p className="text-sm text-muted">
          {t('timeline.undated', { count: timeline.undatedCount })}
        </p>
      )}
    </div>
  )
}
