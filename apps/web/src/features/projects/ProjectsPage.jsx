import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { errorMessage } from '../../api/errors.js'
import { useDocumentTitle } from '../../app/pageMeta.js'
import { useMe, useNotifications, useProjects } from '../../api/hooks.js'
import Button from '../../components/ui/Button.jsx'
import { ProjectCardsSkeleton } from '../../components/ui/Skeleton.jsx'
import { ErrorState } from '../../components/ui/States.jsx'
import { useToast } from '../../components/ui/toastContext.js'
import { formatShortDate, roleLabel } from '../../lib/domain.js'
import { InvitationActions } from '../notifications/NotificationsPanel.jsx'
import CreateProjectDialog from './CreateProjectDialog.jsx'
import { useProjectOrder } from './projectOrder.js'

// Figma: Home 1069:2138 (projects) and 1070:2185 (no projects).
// Both roles use one quiet grey pill, so the project name stays the first thing read.
function RolePill({ role }) {
  const { t } = useTranslation('workspace')
  return (
    <span className="shrink-0 rounded-full bg-[#f1f3f0] px-2.5 py-1 text-xs font-medium text-muted">
      <span className="sr-only">{t('projects.yourRoleSr')}</span>
      {roleLabel(role)}
    </span>
  )
}

// Invitations still waiting for an answer also show on Home, with the same Decline and Accept
// as in Notifications (US-08), so a new member does not have to find them in the bell.
// Figma: Home, pending invitation banner (desktop and mobile).
function PendingInvitations() {
  const { t } = useTranslation('workspace')
  const notifications = useNotifications()
  const pending = (notifications.data?.items ?? []).filter(
    (item) => item.type === 'INVITATION' && item.invitationStatus === 'PENDING',
  )
  if (pending.length === 0) return null
  return (
    <section aria-label={t('projects.invitationsLabel')}>
      <ul className="list-enter flex flex-col gap-3">
        {pending.map((item) => (
          <li
            key={item.id}
            className="flex flex-col gap-3 rounded-xl border border-action bg-white p-4 sm:flex-row sm:items-center sm:gap-4 sm:ps-5"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
              <p className="font-semibold text-body">
                {t('projects.invitedBanner', { actor: item.actorUsername, project: item.projectName })}
              </p>
              <p className="text-muted">{t('projects.invitedMeta', { date: formatShortDate(item.createdAt) })}</p>
            </div>
            <InvitationActions
              notification={item}
              size="large"
              className="grid grid-cols-2 gap-2 sm:flex sm:gap-4"
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

// US-04 lists the user's projects with their role; US-06 opens one.
export default function ProjectsPage() {
  const { t } = useTranslation('workspace')
  const projects = useProjects()
  // The cards follow the order the person set by dragging projects in the sidebar.
  const ordered = useProjectOrder(projects.data, useMe().data?.id).projects
  const [searchParams, setSearchParams] = useSearchParams()
  const toast = useToast()
  const creating = searchParams.get('new') === 'project'
  const empty = projects.data?.length === 0
  useDocumentTitle(t('projects.title'))

  function setCreating(value) {
    setSearchParams(value ? { new: 'project' } : {}, { replace: true })
  }

  const createButton = <Button onClick={() => setCreating(true)}>{t('projects.createButton')}</Button>

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-title font-bold text-body">{t('projects.title')}</h1>
        </div>
        {/* While there are no projects, the empty state holds the only Create project button. */}
        {projects.data?.length > 0 && createButton}
      </div>

      <PendingInvitations />

      {projects.isPending && <ProjectCardsSkeleton />}
      {projects.isError && (
        <ErrorState title={t('projects.loadError')} message={errorMessage(projects.error)} onRetry={() => projects.refetch()} />
      )}
      {empty && (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-line bg-white px-8 py-12 text-center">
          <h2 className="text-xl font-bold text-body">{t('projects.emptyTitle')}</h2>
          <p className="max-w-[420px] text-base text-muted">
            {t('projects.emptyBody')}
          </p>
          {createButton}
        </div>
      )}
      {projects.data?.length > 0 && (
        <ul className="list-enter grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(300px,1fr))]">
          {ordered.map((project) => (
            <li key={project.id}>
              <Link
                to={`/projects/${project.id}/overview`}
                className="card-lift flex h-full flex-col gap-2.5 rounded-card border border-line bg-white p-4 shadow-card hover:border-surface-supporting"
              >
                <span className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="inline-flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-supporting text-xs leading-4 font-medium text-heading"
                  >
                    {project.name.charAt(0).toUpperCase()}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-base leading-[21px] font-semibold text-body"><bdi>{project.name}</bdi></span>
                    {project.description && <span className="text-sm leading-[18px] text-muted"><bdi>{project.description}</bdi></span>}
                  </span>
                  <RolePill role={project.role} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <CreateProjectDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(project) => toast(t('projects.createdToast', { name: project.name }))}
      />
    </section>
  )
}
