import { useTranslation } from 'react-i18next'
import { useActivity } from '../../api/hooks.js'
import Avatar from '../../components/Avatar.jsx'
import Button from '../../components/ui/Button.jsx'
import { describeTaskActivity, activityTime } from './describeActivity.js'

// Task details / Activity (Figma R46): who changed this task, newest first.
export default function TaskActivity({ task }) {
  const { t } = useTranslation(['features', 'common'])
  const activity = useActivity(task.projectId, { taskId: task.id })
  const events = activity.data?.pages.flatMap((page) => page.events) ?? []

  return (
    <section aria-labelledby={`activity-${task.id}`} className="flex flex-col gap-2">
      <h3 id={`activity-${task.id}`} className="text-sm font-medium text-body">
        {t('features:activity.taskActivityTitle')}
      </h3>
      {activity.isPending && <p className="text-sm text-muted">{t('common:states.loading')}</p>}
      {activity.isError && (
        <p className="text-sm text-blocked">
          {t('features:activity.taskLoadError')}{' '}
          <button type="button" onClick={() => activity.refetch()} className="font-medium underline">
            {t('common:actions.tryAgain')}
          </button>
        </p>
      )}
      {activity.isSuccess && events.length === 0 && <p className="text-sm text-muted">{t('features:overview.noChangesYet')}</p>}
      {events.length > 0 && (
        <ol className="list-enter flex flex-col divide-y divide-line">
          {events.map((event) => {
            const { text, more } = describeTaskActivity(event)
            return (
              <li key={event.id} className="flex items-start gap-3 py-2.5">
                <span aria-hidden="true" className="-my-1 flex">
                  <Avatar username={event.actorUsername} size="sm" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="text-sm text-body">
                    <span className="font-semibold text-heading"><bdi>{event.actorUsername}</bdi></span> {text}
                  </p>
                  {more.map((line) => (
                    <p key={line} className="text-sm text-muted">
                      {line}
                    </p>
                  ))}
                </div>
                <time dateTime={event.createdAt} className="shrink-0 text-xs leading-5 text-muted">
                  {activityTime(event.createdAt)}
                </time>
              </li>
            )
          })}
        </ol>
      )}
      {activity.hasNextPage && (
        <Button variant="secondary" className="self-start" onClick={() => activity.fetchNextPage()} loading={activity.isFetchingNextPage}>
          {t('features:activity.showOlder')}
        </Button>
      )}
    </section>
  )
}
