import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useOutletContext } from 'react-router'
import { apiReady } from '../../api/config.js'
import { errorMessage, fieldError } from '../../api/errors.js'
import { useArchiveProject, useDeleteProject, useUpdateProject } from '../../api/hooks.js'
import { useDocumentTitle } from '../../app/pageMeta.js'
import Button from '../../components/ui/Button.jsx'
import Dialog from '../../components/ui/Dialog.jsx'
import { FieldError, TextArea, TextField } from '../../components/ui/Field.jsx'
import { useFocusFirstInvalid } from '../../components/ui/useFocusFirstInvalid.js'
import { useToast } from '../../components/ui/toastContext.js'
import { MAX_TEXT_LENGTH } from '../../lib/domain.js'

export default function ProjectSettingsPage() {
  const { t } = useTranslation(['workspace', 'common'])
  const { project } = useOutletContext()
  const updateProject = useUpdateProject(project.id)
  const formRef = useFocusFirstInvalid(updateProject.error)
  const toast = useToast()
  const [name, setName] = useState(project.name)
  const [description, setDescription] = useState(project.description ?? '')
  useDocumentTitle(t('workspace:projects.settingsTitle'), project.name)

  if (project.role !== 'OWNER' || !apiReady.projectSettings) {
    return (
      <section className="flex flex-col gap-3">
        <h1 className="text-title font-bold text-body">{t('workspace:projects.settingsTitle')}</h1>
        <p className="text-muted">
          {project.role !== 'OWNER'
            ? t('workspace:projects.settingsOwnerOnly')
            : t('workspace:projects.settingsUnavailable')}
        </p>
      </section>
    )
  }

  const nameError = fieldError(updateProject.error, 'name')
  const descriptionError = fieldError(updateProject.error, 'description')

  function submit(event) {
    event.preventDefault()
    updateProject.mutate(
      { name, description },
      {
        onSuccess: (savedProject) => {
          setName(savedProject.name)
          setDescription(savedProject.description ?? '')
          toast(t('workspace:projects.settingsSaved'))
        },
      },
    )
  }

  return (
    <section className="flex w-full max-w-2xl flex-col gap-6">
      <h1 className="text-title font-bold text-body">{t('workspace:projects.settingsTitle')}</h1>
      <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-5 rounded-xl border border-line bg-white p-5 sm:p-6">
        <TextField
          label={t('workspace:projects.nameLabel')}
          required
          maxLength={200}
          value={name}
          onChange={(event) => {
            setName(event.target.value)
            updateProject.reset()
          }}
          error={nameError}
        />
        <TextArea
          label={t('workspace:projects.descriptionLabel')}
          rows={4}
          maxLength={MAX_TEXT_LENGTH}
          value={description}
          onChange={(event) => {
            setDescription(event.target.value)
            updateProject.reset()
          }}
          error={descriptionError}
          className="resize-y"
        />
        {updateProject.isError && !nameError && !descriptionError && (
          <FieldError role="alert">{errorMessage(updateProject.error)}</FieldError>
        )}
        <div className="flex justify-end">
          <Button type="submit" loading={updateProject.isPending} fullOnPhone>
            {t('common:actions.saveChanges')}
          </Button>
        </div>
      </form>
      <ArchiveSection project={project} />
      <DeleteSection project={project} />
    </section>
  )
}

// Archiving closes the board, chat and reports for everyone. The project log stays, so each
// member can still see who did what under Settings > Archived projects.
function ArchiveSection({ project }) {
  const { t } = useTranslation(['workspace', 'common'])
  const [confirming, setConfirming] = useState(false)
  const archive = useArchiveProject(project.id)
  const navigate = useNavigate()
  const toast = useToast()

  function close() {
    setConfirming(false)
    archive.reset()
  }

  function confirm() {
    archive.mutate(undefined, {
      onSuccess: () => {
        navigate('/projects')
        toast(t('workspace:projects.archivedToast', { name: project.name }))
      },
    })
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-white p-5 sm:p-6">
      <h2 className="text-base font-semibold text-body">{t('workspace:projects.archiveTitle')}</h2>
      <p className="text-sm text-muted">
        {t('workspace:projects.archiveBody')}
      </p>
      <div>
        <Button variant="danger" onClick={() => setConfirming(true)} fullOnPhone>
          {t('workspace:projects.archiveTitle')}
        </Button>
      </div>
      <Dialog
        open={confirming}
        onClose={close}
        title={t('workspace:projects.archiveConfirmTitle', { name: project.name })}
        description={t('workspace:projects.archiveConfirmBody')}
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              {t('common:actions.cancel')}
            </Button>
            <Button variant="danger" loading={archive.isPending} onClick={confirm}>
              {t('workspace:projects.archiveTitle')}
            </Button>
          </>
        }
      >
        {archive.isError && <FieldError role="alert">{errorMessage(archive.error)}</FieldError>}
      </Dialog>
    </div>
  )
}

// US-27: delete the project now, for everyone, without archiving it first. Unlike archiving,
// the project log goes too, so the owner types the project name to confirm.
function DeleteSection({ project }) {
  const { t } = useTranslation(['workspace', 'common'])
  const [confirming, setConfirming] = useState(false)
  const [typedName, setTypedName] = useState('')
  const remove = useDeleteProject(project.id)
  const navigate = useNavigate()
  const toast = useToast()
  const nameMatches = typedName === project.name

  function close() {
    setConfirming(false)
    setTypedName('')
    remove.reset()
  }

  function confirm(event) {
    event.preventDefault()
    if (!nameMatches) return
    remove.mutate(undefined, {
      onSuccess: () => {
        navigate('/projects', { replace: true })
        toast(t('workspace:projects.deletedToast', { name: project.name }))
      },
    })
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-white p-5 sm:p-6">
      <h2 className="text-base font-semibold text-body">{t('workspace:projects.deleteTitle')}</h2>
      <p className="text-sm text-muted">
        {t('workspace:projects.deleteBody')}
      </p>
      <div>
        <Button variant="danger" onClick={() => setConfirming(true)} fullOnPhone>
          {t('workspace:projects.deleteTitle')}
        </Button>
      </div>
      <Dialog
        open={confirming}
        onClose={close}
        title={t('workspace:projects.deleteConfirmTitle', { name: project.name })}
        description={t('workspace:projects.deleteConfirmBody')}
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              {t('common:actions.cancel')}
            </Button>
            <Button type="submit" form="delete-project-form" variant="danger" loading={remove.isPending} disabled={!nameMatches}>
              {t('workspace:projects.deleteTitle')}
            </Button>
          </>
        }
      >
        <form id="delete-project-form" onSubmit={confirm} noValidate className="flex flex-col gap-3">
          <TextField
            label={t('workspace:projects.deleteTypeLabel', { name: project.name })}
            value={typedName}
            autoComplete="off"
            onChange={(event) => {
              setTypedName(event.target.value)
              remove.reset()
            }}
          />
          {remove.isError && <FieldError role="alert">{errorMessage(remove.error)}</FieldError>}
        </form>
      </Dialog>
    </div>
  )
}
