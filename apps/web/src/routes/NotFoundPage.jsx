import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useDocumentTitle } from '../app/pageMeta.js'

export default function NotFoundPage() {
  const { t } = useTranslation('public')
  useDocumentTitle(t('errors.notFoundTitle'))
  return (
    <section>
      <h1 className="text-2xl font-bold text-heading">{t('errors.notFoundTitle')}</h1>
      <p className="mt-2">{t('errors.notFoundBody')}</p>
      <Link to="/projects" className="mt-4 inline-flex min-h-11 items-center font-medium text-action underline">
        {t('errors.goToProjects')}
      </Link>
    </section>
  )
}
