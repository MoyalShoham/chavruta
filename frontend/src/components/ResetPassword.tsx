import { useLayoutEffect, useState, type FormEvent } from 'react'
import { post } from '../api'
import { useAttempt } from '../errors'
import { useI18n } from '../i18n'
import { forgetToken, tokenInAddress } from '../reset'
import type { User } from '../types'
import { BrandMark } from '../ui'
import { ErrorNotice } from './ErrorNotice'
import { PasswordField } from './PasswordField'

/** Where a one-time link leads: choose a new password, and be signed in with it. */
export function ResetPassword({
  onSignedIn,
  onLeave,
}: {
  onSignedIn: (u: User) => void
  onLeave: () => void
}) {
  const { t } = useI18n()
  const [token, setToken] = useState(tokenInAddress)
  const [chosen, setChosen] = useState('')
  const [busy, setBusy] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const { failed, attempt } = useAttempt()

  // before the screen is painted: the token is never in the address of a screen that can be seen
  useLayoutEffect(() => {
    if (window.location.hash) forgetToken()
    // another link opened in the same tab changes only what is after the #
    const onHash = () => {
      const next = tokenInAddress()
      if (!next) return
      setToken(next)
      setUser(null)
      forgetToken()
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    attempt(() =>
      post<User>('/api/password/reset', { token, new_password: chosen })
        .then((u) => {
          setUser(u)
          onSignedIn(u)
        })
        .finally(() => setBusy(false)),
    )
  }

  if (user)
    return (
      <div className="login panel" role="status">
        <h2>{t('resetDone')}</h2>
        <p className="account-name">
          {t('signedInAs')} <bdi>{user.username}</bdi>
        </p>
        <p className="muted small">{t('resetDoneNote')}</p>
        <button type="button" className="btn" onClick={onLeave}>
          {t('startLearning')}
        </button>
      </div>
    )
  if (!token)
    return (
      <div className="login panel">
        <h2>{t('resetTitle')}</h2>
        <p>{t('resetNoToken')}</p>
        <button type="button" className="btn secondary" onClick={onLeave}>
          {t('toHome')}
        </button>
      </div>
    )
  return (
    <form className="login panel" onSubmit={submit} noValidate>
      <div className="login-head">
        <span className="hero-mark">
          <BrandMark size={32} />
        </span>
        <h2>{t('resetTitle')}</h2>
        <p className="lead">{t('resetLead')}</p>
      </div>
      <PasswordField label={t('newPassword')} value={chosen} onChange={setChosen} kind="new" />
      <p className="muted small">{t('newPasswordHint')}</p>
      {failed && <ErrorNotice error={failed.error} />}
      <button type="submit" disabled={busy || !chosen}>
        {t('resetSave')}
      </button>
    </form>
  )
}
