import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage, fieldError } from '../../api/errors.js'
import { useMe, useSetUsername } from '../../api/hooks.js'
import { useDocumentTitle } from '../../app/pageMeta.js'
import Button from '../../components/ui/Button.jsx'
import { FieldError, TextField } from '../../components/ui/Field.jsx'
import SegmentedControl from '../../components/ui/SegmentedControl.jsx'
import { useFocusFirstInvalid } from '../../components/ui/useFocusFirstInvalid.js'
import { LoadingState } from '../../components/ui/States.jsx'
import { useToast } from '../../components/ui/toastContext.js'
import { setLocale } from '../../i18n/index.js'
import { formatLongDate } from '../../lib/format.js'
import ArchivedProjectsList from '../archive/ArchivedProjectsList.jsx'

function changeHint(me, t, now = new Date()) {
  const next = me.usernameChangeableAt && new Date(me.usernameChangeableAt)
  if (next && next > now) return t('shell:account.usernameChangeAgain', { date: formatLongDate(next) })
  return t('shell:account.usernameChangeEvery30')
}

function ProfileForm({ me }) {
  const { t } = useTranslation(['shell', 'common'])
  const setUsername = useSetUsername()
  const formRef = useFocusFirstInvalid(setUsername.error)
  const toast = useToast()
  const [username, setValue] = useState(me.username ?? '')
  const unchanged = username.trim().replace(/^@/, '').toLowerCase() === me.username
  const changeRule = changeHint(me, t)

  function save(event) {
    event.preventDefault()
    setUsername.mutate(username, {
      onSuccess: (user) => toast(t('shell:account.usernameSaved', { username: user.username })),
    })
  }

  const usernameError = fieldError(setUsername.error, 'username')

  return (
    <form ref={formRef} onSubmit={save} noValidate className="flex max-w-md flex-col gap-6">
      <TextField label={t('shell:account.email')} name="email" dir="ltr" value={me.email} readOnly disabled />
      <TextField
        label={t('shell:account.username')}
        name="username"
        dir="ltr"
        autoComplete="username"
        required
        value={username}
        onChange={(event) => {
          setValue(event.target.value)
          if (setUsername.isError) setUsername.reset()
        }}
        hint={`${t('shell:account.usernameRule')} ${changeRule}`}
        error={usernameError}
      />
      {setUsername.isError && !usernameError && <FieldError role="alert">{errorMessage(setUsername.error)}</FieldError>}
      <div>
        <Button type="submit" loading={setUsername.isPending} disabled={unchanged} fullOnPhone>
          {t('common:actions.save')}
        </Button>
      </div>
    </form>
  )
}

// US-03: Account settings, opened from the bottom of the sidebar: Appearance (Language),
// "Profile & security" (docs/ui-ux-guidelines.md) and Archived projects.
export default function AccountSettingsPage() {
  const { t, i18n } = useTranslation(['shell', 'common'])
  const me = useMe()
  const locale = i18n.resolvedLanguage === 'ar' ? 'ar' : 'en'
  useDocumentTitle(t('shell:account.title'))

  if (!me.data) return <LoadingState />

  return (
    <section>
      <h1 className="text-title font-bold text-body">{t('shell:account.title')}</h1>

      <div className="mt-6 rounded-card border border-line bg-white p-5 sm:p-6">
        <h2 className="mb-4 text-base font-semibold text-body">{t('shell:account.appearance')}</h2>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-body">{t('shell:account.languageLabel')}</span>
          <SegmentedControl
            label={t('shell:account.languageLabel')}
            value={locale}
            onChange={(next) => setLocale(next)}
            options={[
              ['en', t('common:language.en')],
              ['ar', t('common:language.ar')],
            ]}
          />
        </div>
      </div>

      <div className="mt-6 rounded-card border border-line bg-white p-5 sm:p-6">
        <h2 className="mb-6 text-base font-semibold text-body">{t('shell:account.profileAndSecurity')}</h2>
        <ProfileForm key={me.data.username} me={me.data} />
      </div>
      <ArchivedProjectsList />
    </section>
  )
}
