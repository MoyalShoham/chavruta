import { LogOut } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { del, post } from '../api'
import { useAttempt } from '../errors'
import { useI18n } from '../i18n'
import type { User } from '../types'
import { ErrorNotice } from './ErrorNotice'
import { PasswordField } from './PasswordField'

/** The built-in learner account, which everyone who has its password uses. */
const SHARED = 'learner'

/** Deletes the account and all that is in it. It takes the password, and a press of its own. */
function DeleteAccount({ onDeleted }: { onDeleted: () => void }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const { failed, attempt } = useAttempt()
  if (!open)
    return (
      <button type="button" className="link-btn" onClick={() => setOpen(true)}>
        {t('deleteAccount')}
      </button>
    )
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    attempt(() =>
      post('/api/account/delete', { password })
        .finally(() => setBusy(false))
        .then(onDeleted),
    )
  }
  return (
    <form className="account-form" onSubmit={submit} noValidate>
      <h3>{t('deleteAccount')}</h3>
      <p className="small">{t('deleteAccountText')}</p>
      <PasswordField
        label={t('currentPassword')}
        value={password}
        onChange={setPassword}
        kind="current"
      />
      {failed && <ErrorNotice error={failed.error} />}
      <button type="submit" className="btn danger" disabled={busy || !password}>
        {t('deleteAccountNow')}
      </button>
      <button type="button" className="btn secondary" onClick={() => setOpen(false)}>
        {t('cancel')}
      </button>
    </form>
  )
}

/** The signed-in person's account: sign out, change the password, and delete it. */
export function AccountPanel({
  user,
  onSignedOut,
  onDeleted,
}: {
  user: User
  onSignedOut: () => void
  onDeleted: () => void
}) {
  const { t } = useI18n()
  const [current, setCurrent] = useState('')
  const [chosen, setChosen] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const { failed, attempt } = useAttempt()
  const leaving = useAttempt()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setDone(false)
    attempt(() =>
      post('/api/password', { current, new_password: chosen })
        .then(() => {
          setDone(true)
          setCurrent('')
          setChosen('')
        })
        .finally(() => setBusy(false)),
    )
  }
  return (
    <div className="login panel">
      <h2>{t('myAccount')}</h2>
      <p className="account-name">
        {t('signedInAs')} <bdi>{user.username}</bdi>
      </p>
      <button
        type="button"
        className="btn secondary"
        onClick={() => leaving.attempt(() => del('/api/session').then(onSignedOut))}
      >
        <LogOut size={16} className="flip-rtl" aria-hidden="true" />
        {t('signOut')}
      </button>
      {leaving.failed && (
        <ErrorNotice error={leaving.failed.error} onRetry={leaving.failed.again} />
      )}
      <form className="account-form" onSubmit={submit} noValidate>
        <h3>{t('changePassword')}</h3>
        {/* tells a password manager whose password this is */}
        <input type="text" value={user.username} autoComplete="username" readOnly hidden />
        <PasswordField
          label={t('currentPassword')}
          value={current}
          onChange={setCurrent}
          kind="current"
        />
        <PasswordField label={t('newPassword')} value={chosen} onChange={setChosen} kind="new" />
        <p className="muted small">
          {t('newPasswordHint')} {t('otherDevices')}
        </p>
        {user.username === SHARED && <p className="small">{t('sharedAccount')}</p>}
        {failed && <ErrorNotice error={failed.error} />}
        {done && (
          <p className="notice" role="status">
            {t('passwordChanged')}
          </p>
        )}
        <button type="submit" disabled={busy || !current || !chosen}>
          {t('changePassword')}
        </button>
      </form>
      {user.role !== 'ADMIN' && user.username !== SHARED && <DeleteAccount onDeleted={onDeleted} />}
    </div>
  )
}
