import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { errorMessage } from '../../api/errors.js'
import { useRestoreProject } from '../../api/hooks.js'
import Button from '../../components/ui/Button.jsx'
import Dialog from '../../components/ui/Dialog.jsx'
import { FieldError } from '../../components/ui/Field.jsx'
import { useToast } from '../../components/ui/toastContext.js'

// Owner only: reopens the archived project for everyone it had, then opens its overview.
export default function RestoreProjectDialog({ project, onClose }) {
  const { t } = useTranslation(['shell', 'common'])
  const restore = useRestoreProject()
  const navigate = useNavigate()
  const toast = useToast()

  function close() {
    restore.reset()
    onClose()
  }

  function confirm() {
    restore.mutate(project.id, {
      onSuccess: () => {
        navigate(`/projects/${project.id}/overview`)
        toast(t('shell:archive.restoredToast', { name: project.name }))
        onClose()
      },
    })
  }

  return (
    <Dialog
      open={Boolean(project)}
      onClose={close}
      title={project ? t('shell:archive.restoreTitle', { name: project.name }) : ''}
      description={t('shell:archive.restoreDescription')}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            {t('common:actions.cancel')}
          </Button>
          <Button loading={restore.isPending} onClick={confirm}>
            {t('shell:archive.restoreProject')}
          </Button>
        </>
      }
    >
      {restore.isError && <FieldError role="alert">{errorMessage(restore.error)}</FieldError>}
    </Dialog>
  )
}
