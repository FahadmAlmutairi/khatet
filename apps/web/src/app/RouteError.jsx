import { useTranslation } from 'react-i18next'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router'

export default function RouteError() {
  const { t } = useTranslation('public')
  const error = useRouteError()
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : t('errors.routeErrorBody')

  return (
    <main className="mx-auto max-w-xl px-4 py-12" role="alert">
      <h1 className="text-2xl font-bold text-heading">{t('errors.routeErrorTitle')}</h1>
      <p className="mt-2">{message}</p>
      <Link to="/projects" className="mt-4 inline-flex min-h-11 items-center font-medium text-action underline">
        {t('errors.goToProjects')}
      </Link>
    </main>
  )
}
