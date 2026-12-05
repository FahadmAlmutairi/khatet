import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage, fieldError } from '../../api/errors.js'
import { useCreateProject } from '../../api/hooks.js'
import Button from '../../components/ui/Button.jsx'
import Dialog, { MobileBackBar } from '../../components/ui/Dialog.jsx'
import { FieldError, TextArea, TextField } from '../../components/ui/Field.jsx'
import { useFocusFirstInvalid } from '../../components/ui/useFocusFirstInvalid.js'
import { MAX_TEXT_LENGTH } from '../../lib/domain.js'

// US-05: a project needs a name; the description is optional.
// Figma: a centred window on desktop (1035:6527) and a full page on mobile (744:2).
export default function CreateProjectDialog({ open, onClose, onCreated }) {
  const { t } = useTranslation(['workspace', 'shell', 'common'])
  const createProject = useCreateProject()
  const formRef = useFocusFirstInvalid(createProject.error)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const titleId = useId()

  function close() {
    setName('')
    setDescription('')
    createProject.reset()
    onClose()
  }

  function submit(event) {
    event.preventDefault()
    createProject.mutate(
      { name, description },
      {
        onSuccess: (project) => {
          close()
          onCreated?.(project)
        },
      },
    )
  }

  const nameError = fieldError(createProject.error, 'name')

  return (
    <Dialog open={open} onClose={close} variant="page" width={560} labelledBy={titleId}>
      <MobileBackBar label={t('shell:nav.home')} onBack={close} />
      <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-4 px-5 pt-3 pb-6 sm:p-7">
        <h2 id={titleId} className="text-[26px] leading-normal font-bold text-body sm:text-2xl sm:font-semibold">
          {t('workspace:projects.createTitle')}
        </h2>
        <TextField
          label={t('workspace:projects.nameLabel')}
          required
          value={name}
          onChange={(event) => {
            setName(event.target.value)
            if (createProject.isError) createProject.reset()
          }}
          placeholder={t('workspace:projects.namePlaceholder')}
          error={nameError}
          autoFocus
        />
        <TextArea
          label={t('workspace:projects.descriptionLabel')}
          rows={3}
          maxLength={MAX_TEXT_LENGTH}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={t('workspace:projects.descriptionPlaceholder')}
          className="h-[78px] resize-none"
        />
        {createProject.isError && !nameError && (
          <FieldError role="alert">{errorMessage(createProject.error)}</FieldError>
        )}
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={close} className="max-sm:hidden">
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" loading={createProject.isPending} fullOnPhone>
            {t('workspace:projects.createButton')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
