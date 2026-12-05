import { useTranslation } from 'react-i18next'
import Button from './Button.jsx'
import Dialog from './Dialog.jsx'

// Asked before a form with unsaved changes closes.
export default function DiscardChangesDialog({ open, onKeep, onDiscard }) {
  const { t } = useTranslation('common')
  return (
    <Dialog
      open={open}
      onClose={onKeep}
      title={t('actions.discardChanges')}
      footer={
        <>
          <Button variant="secondary" onClick={onKeep}>
            {t('actions.keepEditing')}
          </Button>
          <Button variant="danger" onClick={onDiscard}>
            {t('actions.discard')}
          </Button>
        </>
      }
    >
      <p className="text-base">{t('actions.discardChangesBody')}</p>
    </Dialog>
  )
}
