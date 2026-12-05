import { useTranslation } from 'react-i18next'
import { errorMessage } from '../../api/errors.js'
import { useDeleteArchivedProject } from '../../api/hooks.js'
import Button from '../../components/ui/Button.jsx'
import Dialog from '../../components/ui/Dialog.jsx'
import { FieldError } from '../../components/ui/Field.jsx'
import { useToast } from '../../components/ui/toastContext.js'

// Deletes the archived project log for the signed-in user only. The other members keep theirs;
// the project is removed for good once every member has deleted it.
export default function DeleteArchivedDialog({ project, onClose, onDeleted }) {
  const { t } = useTranslation(['shell', 'common'])
  const remove = useDeleteArchivedProject()
  const toast = useToast()

  function close() {
    remove.reset()
    onClose()
  }

  function confirm() {
    remove.mutate(project.id, {
      onSuccess: () => {
        toast(t('shell:archive.deletedToast', { name: project.name }))
        onDeleted?.()
        onClose()
      },
    })
  }

  return (
    <Dialog
      open={Boolean(project)}
      onClose={close}
      title={project ? t('shell:archive.deleteTitle', { name: project.name }) : ''}
      description={t('shell:archive.deleteDescription')}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            {t('common:actions.cancel')}
          </Button>
          <Button variant="danger" loading={remove.isPending} onClick={confirm}>
            {t('shell:archive.deletePermanently')}
          </Button>
        </>
      }
    >
      {remove.isError && <FieldError role="alert">{errorMessage(remove.error)}</FieldError>}
    </Dialog>
  )
}
