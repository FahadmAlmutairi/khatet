import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { errorMessage, fieldError } from '../../api/errors.js'
import { useRequestCode, useVerifyCode } from '../../api/hooks.js'
import { takeReturnTo } from '../../api/returnTo.js'
import Button, { Spinner } from '../../components/ui/Button.jsx'
import AuthLayout from './AuthLayout.jsx'
import CodeInput, { LENGTH as CODE_LENGTH } from './CodeInput.jsx'
import { FieldError } from '../../components/ui/Field.jsx'
import { useTakingLong } from '../../components/ui/useTakingLong.js'

// Supabase sends at most one code a minute to the same address.
const RESEND_SECONDS = 60

export default function VerifyCodePage() {
  const { t } = useTranslation(['auth', 'common'])
  const navigate = useNavigate()
  const email = useLocation().state?.email
  const verify = useVerifyCode()
  const resend = useRequestCode()
  const [code, setCode] = useState('')
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS)
  // Set while a check is on its way, so filling the last box and pressing Verify send it once.
  const checking = useRef(false)
  const lastCode = useRef('')
  const verifyIsSlow = useTakingLong(verify.isPending)

  useEffect(() => {
    if (secondsLeft <= 0) return undefined
    const timer = setTimeout(() => setSecondsLeft((value) => value - 1), 1000)
    return () => clearTimeout(timer)
  }, [secondsLeft])

  if (!email) return <Navigate to="/sign-in" replace />

  function check(value) {
    if (checking.current) return
    checking.current = true
    verify.mutate(value, {
      onSuccess: (user) => navigate(user.username ? takeReturnTo() : '/sign-in/username', { replace: true }),
      onSettled: () => {
        checking.current = false
        // Digits typed while this check was on its way would otherwise never be checked.
        if (lastCode.current !== value && lastCode.current.length === CODE_LENGTH) check(lastCode.current)
      },
    })
  }

  function submit(event) {
    event.preventDefault()
    check(code)
  }

  // The code is checked as soon as the last box is filled; the Verify button stays for anyone who prefers it.
  function changeCode(next) {
    const changed = next !== lastCode.current
    lastCode.current = next
    setCode(next)
    if (changed && next.length === CODE_LENGTH) check(next)
  }

  function sendAgain() {
    resend.mutate(email, {
      onSuccess: () => {
        setSecondsLeft(RESEND_SECONDS)
        lastCode.current = ''
        setCode('')
        verify.reset()
      },
    })
  }

  const codeError = fieldError(verify.error, 'code')
  const countdown = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`

  return (
    <AuthLayout title={t('auth:verify.title')}>
      <p className="text-sm leading-[21px] text-muted">
        {t('auth:verify.sentTo', { email })}
      </p>
      <p className="-my-3 flex min-h-11 items-center gap-1 text-label font-semibold text-heading">
        {t('auth:verify.wrongEmail')}
        <Link to="/sign-in" className="inline-flex min-h-11 items-center font-medium text-action underline underline-offset-2 hover:text-heading">
          {t('auth:verify.changeIt')}
        </Link>
      </p>
      <form onSubmit={submit} noValidate className="flex flex-col gap-6">
        <CodeInput value={code} onChange={changeCode} error={codeError} />
        {verify.isError && !codeError && (
          <FieldError role="alert">{errorMessage(verify.error)}</FieldError>
        )}
        <Button type="submit" loading={verify.isPending} fullOnPhone className="w-full max-sm:h-12">
          {t('auth:verify.verifyCode')}
        </Button>
        {verifyIsSlow && (
          <p role="status" className="-mt-3 text-center text-label text-muted">
            {t('common:states.takingLong')}
          </p>
        )}
      </form>
      {/* Only the moment a new code can be requested is announced, not every second. */}
      <p className="sr-only" aria-live="polite">
        {secondsLeft > 0 ? '' : t('auth:verify.canRequestNow')}
      </p>
      <div className="-mt-1 flex justify-center text-label text-muted">
        {secondsLeft > 0 ? (
          <p>{t('auth:verify.waitTimer', { time: countdown })}</p>
        ) : (
          <button
            type="button"
            onClick={sendAgain}
            disabled={resend.isPending}
            className="-my-3 inline-flex min-h-11 items-center gap-2 font-semibold text-action hover:underline"
          >
            {resend.isPending && <Spinner />}
            {t('auth:verify.sendNewCode')}
          </button>
        )}
      </div>
    </AuthLayout>
  )
}
