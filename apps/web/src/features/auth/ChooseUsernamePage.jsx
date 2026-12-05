import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate } from 'react-router'
import { errorMessage, fieldError } from '../../api/errors.js'
import { useMe, useSetUsername } from '../../api/hooks.js'
import { takeReturnTo } from '../../api/returnTo.js'
import Button from '../../components/ui/Button.jsx'
import { FieldError, TextField } from '../../components/ui/Field.jsx'
import { useFocusFirstInvalid } from '../../components/ui/useFocusFirstInvalid.js'
import { LoadingState } from '../../components/ui/States.jsx'
import AuthLayout from './AuthLayout.jsx'

// US-01: a new user picks a unique username before using projects.
export default function ChooseUsernamePage() {
  const { t } = useTranslation('auth')
  const navigate = useNavigate()
  const me = useMe()
  const setUsername = useSetUsername()
  const formRef = useFocusFirstInvalid(setUsername.error)
  const [username, setValue] = useState('')

  if (me.isPending) return <LoadingState />
  if (!me.data) return <Navigate to="/sign-in" replace />
  if (me.data.username) return <Navigate to="/projects" replace />

  function submit(event) {
    event.preventDefault()
    setUsername.mutate(username, { onSuccess: () => navigate(takeReturnTo(), { replace: true }) })
  }

  const usernameError = fieldError(setUsername.error, 'username')

  return (
    <AuthLayout title={t('username.title')}>
      <p className="text-sm leading-[21px] text-muted">{t('username.subtitle')}</p>
      <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
        <TextField
          label={t('username.label')}
          name="username"
          dir="ltr"
          autoComplete="username"
          required
          value={username}
          onChange={(event) => setValue(event.target.value)}
          placeholder={t('username.placeholder')}
          hint={t('username.hint')}
          error={usernameError}
        />
        {setUsername.isError && !usernameError && (
          <FieldError role="alert">{errorMessage(setUsername.error)}</FieldError>
        )}
        <Button type="submit" loading={setUsername.isPending} fullOnPhone className="w-full max-sm:h-12">
          {t('username.submit')}
        </Button>
      </form>
    </AuthLayout>
  )
}
