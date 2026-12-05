import { Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, useParams } from 'react-router'
import { errorMessage } from '../../api/errors.js'
import { useProject } from '../../api/hooks.js'
import { PageSkeleton } from '../../components/ui/Skeleton.jsx'
import { ErrorState } from '../../components/ui/States.jsx'

// Loads the project once for its pages; a non-member gets a not-found message (NFR-11).
export default function ProjectLayout() {
  const { t } = useTranslation('workspace')
  const { projectId } = useParams()
  const project = useProject(projectId)

  if (project.isPending) return <PageSkeleton label={t('projects.opening')} />
  if (project.error?.code === 'PROJECT_ARCHIVED') {
    return (
      <div className="mx-auto max-w-xl">
        <ErrorState title={t('projects.archivedTitle')} message={t('projects.archivedMessage')} />
        <Link to={`/account/archived/${projectId}`} className="mt-4 inline-flex min-h-11 items-center font-medium text-action underline">
          {t('projects.openLog')}
        </Link>
      </div>
    )
  }
  if (project.isError) {
    return (
      <div className="mx-auto max-w-xl">
        <ErrorState title={t('projects.openError')} message={errorMessage(project.error)} />
        <Link to="/projects" className="mt-4 inline-flex min-h-11 items-center font-medium text-action underline">
          {t('projects.goToProjects')}
        </Link>
      </div>
    )
  }
  return (
    <Suspense fallback={<PageSkeleton label={t('projects.opening')} />}>
      <Outlet context={{ project: project.data }} />
    </Suspense>
  )
}
