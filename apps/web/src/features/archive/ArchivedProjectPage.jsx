import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { errorMessage } from '../../api/errors.js'
import { useArchivedProject } from '../../api/hooks.js'
import { useDocumentTitle } from '../../app/pageMeta.js'
import Button from '../../components/ui/Button.jsx'
import { ErrorState, LoadingState } from '../../components/ui/States.jsx'
import { formatShortDate, statusLabel } from '../../lib/domain.js'
import { ProjectLog } from '../activity/ActivityPage.jsx'
import DeleteArchivedDialog from './DeleteArchivedDialog.jsx'
import RestoreProjectDialog from './RestoreProjectDialog.jsx'

const STATUSES = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'READY_FOR_REVIEW', 'DONE']

// An archived project: the summary copied when it was archived, and its full project log.
export default function ArchivedProjectPage() {
  const { t } = useTranslation('shell')
  const { archivedId } = useParams()
  const archived = useArchivedProject(archivedId)
  const navigate = useNavigate()
  const [deleting, setDeleting] = useState(false)
  const [restoring, setRestoring] = useState(false)
  useDocumentTitle(t('archive.pageTitle'), archived.data?.name)

  if (archived.isPending) return <LoadingState label={t('archive.opening')} />
  if (archived.isError) {
    return (
      <div className="mx-auto max-w-xl">
        <ErrorState title={t('archive.openError')} message={errorMessage(archived.error)} />
        <Link to="/account" className="mt-4 inline-flex min-h-11 items-center font-medium text-action underline">
          {t('archive.goToSettings')}
        </Link>
      </div>
    )
  }

  const project = archived.data
  const summary = project.summary ?? {}
  const tasks = summary.tasks

  return (
    <section className="flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-title font-bold text-body"><bdi>{project.name}</bdi></h1>
        <p className="text-sm text-muted">
          {t('archive.closedBanner', { username: project.archivedByUsername, date: formatShortDate(project.archivedAt) })}
        </p>
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-body">{t('archive.summaryHeading')}</h2>
        {summary.description && <p className="text-sm text-body"><bdi>{summary.description}</bdi></p>}
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          {summary.members && (
            <div>
              <dt className="font-medium text-heading">{t('archive.members')}</dt>
              <dd className="mt-1 text-body">
                {summary.members
                  .map((member) => (member.role === 'OWNER' ? t('archive.ownerTag', { username: member.username }) : member.username))
                  .join(', ')}
              </dd>
            </div>
          )}
          {tasks && (
            <div>
              <dt className="font-medium text-heading">{t('archive.tasks')}</dt>
              <dd className="mt-1 text-body">
                {t('archive.tasksTotal', { count: tasks.total })}
                {tasks.total > 0 &&
                  `: ${STATUSES.filter((status) => tasks.byStatus?.[status])
                    .map((status) => `${tasks.byStatus[status]} ${statusLabel(status)}`)
                    .join(', ')}`}
              </dd>
            </div>
          )}
        </dl>
        <div className="flex flex-wrap gap-2">
          {project.role === 'OWNER' && (
            <Button variant="secondary" onClick={() => setRestoring(true)} fullOnPhone>
              {t('archive.restoreProject')}
            </Button>
          )}
          <Button variant="danger" onClick={() => setDeleting(true)} fullOnPhone>
            {t('archive.deletePermanently')}
          </Button>
        </div>
      </div>

      <ProjectLog projectId={project.id} heading={<h2 className="text-lg font-semibold text-body">{t('archive.projectLog')}</h2>} />

      <DeleteArchivedDialog
        project={deleting ? project : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate('/account')}
      />
      <RestoreProjectDialog project={restoring ? project : null} onClose={() => setRestoring(false)} />
    </section>
  )
}
