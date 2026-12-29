import { useState, type FormEvent } from 'react'
import { useAccount } from '../account'
import { ApiError, post } from '../api'
import { useAttempt } from '../errors'
import { useI18n } from '../i18n'
import type { ClosedStatus, User } from '../types'
import { BrandMark } from '../ui'
import { ErrorNotice } from './ErrorNotice'
import { LegalLinks, SignUpConsent } from './Legal'
import { PasswordField } from './PasswordField'

export function Closed({ status }: { status: ClosedStatus }) {
  const { lang, t } = useI18n()
  const reason = lang === 'he' ? status.reason_he : status.reason
  const isShabbat = !status.reason || status.reason.startsWith('Shabbat')
  const until = status.until
    ? new Date(status.until).toLocaleString(lang === 'he' ? 'he-IL' : 'en-GB', {
        weekday: 'long',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null
  return (
    <main className="closed" role="main">
      <div className="candles" aria-hidden="true">
        {[0, 1].map((i) => (
          <span key={i} className="candle">
            <span className="flame" />
            <span className="wax" />
          </span>
        ))}
      </div>
      <h1>{isShabbat ? t('closedTitle') : t('closedYomTov')}</h1>
      <p>
        {t('closedText')} {reason}.
      </p>
      {until && (
        <p className="big">
          {t('opensAt')}
          {until}
        </p>
      )}
      {status.source === 'fallback' && <p className="muted">{t('timesFallback')}</p>}
      {status.legal && <LegalLinks />}
    </main>
  )
}

export function Starting({ offline = false }: { offline?: boolean }) {
  const { t } = useI18n()
  return (
    <main className="closed starting" role="main">
      <BrandMark size={44} />
      <h1>{t('appName')}</h1>
      <p role="status">{t(offline ? 'errOffline' : 'starting')}</p>
      <span className="spinner" aria-hidden="true" />
    </main>
  )
}

export function Login({
  onSignedIn,
  canSignUp = false,
  needsCode = false,
  returning = false,
}: {
  onSignedIn: (u: User) => void
  /** the server lets anyone open an account */
  canSignUp?: boolean
  /** ... who has the invite code */
  needsCode?: boolean
  /** it is open over a screen, which is there again after signing in */
  returning?: boolean
}) {
  const { t } = useI18n()
  const { legal = false } = useAccount()
  const [creating, setCreating] = useState(false)
  // on a server where anyone signs up, the built-in learner account is not the one to suggest
  const [username, setUsername] = useState(canSignUp ? '' : 'learner')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const { failed, attempt, reset } = useAttempt()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (creating && legal && !consent) {
      attempt(() => Promise.reject(new ApiError(422, 'consent is needed', null, 'consent')))
      return
    }
    setBusy(true)
    const name = username.trim().toLowerCase()
    attempt(() =>
      (creating
        ? post<User>('/api/signup', {
            username: name,
            password,
            display_name: displayName,
            ...(needsCode && { code }),
            ...(legal && { consent }),
          }).catch((err: unknown) => {
            // the one thing this route refuses with 403, whether or not it says why
            if (err instanceof ApiError && err.status === 403)
              throw new ApiError(403, err.message, null, 'wrong_invite')
            throw err
          })
        : post<User>('/api/session', { username: name, password })
      )
        .finally(() => setBusy(false))
        .then(onSignedIn),
    )
  }
  const title = creating ? t('signUp') : t('signIn')
  return (
    <form className="login panel" onSubmit={submit} noValidate>
      <div className="login-head">
        <span className="hero-mark">
          <BrandMark size={32} />
        </span>
        <h2>{title}</h2>
        <p className="lead">{t(returning ? 'backHere' : 'loginLead')}</p>
      </div>
      <label>
        {t('username')}
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          data-autofocus
        />
      </label>
      {creating && (
        <label>
          {t('displayName')}
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            autoComplete="name"
          />
        </label>
      )}
      <PasswordField
        label={t('password')}
        value={password}
        onChange={setPassword}
        kind={creating ? 'new' : 'current'}
      />
      {creating && needsCode && (
        <label>
          {t('inviteCode')}
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </label>
      )}
      {creating && <p className="muted small">{t('signUpHint')}</p>}
      {creating && legal && <SignUpConsent given={consent} onChange={setConsent} />}
      {failed && <ErrorNotice error={failed.error} />}
      <button type="submit" disabled={busy}>
        {title}
      </button>
      {!creating && <p className="muted small">{t('forgotPassword')}</p>}
      {canSignUp && (
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            setCreating(!creating)
            reset()
          }}
        >
          {creating ? t('haveAccount') : t('noAccount')}
        </button>
      )}
    </form>
  )
}
