import { NotebookPen } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError, post } from '../api'
import { useI18n } from '../i18n'
import type { ClosedStatus, Note, User } from '../types'
import { BrandMark, EmptyState } from '../ui'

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
    </main>
  )
}

export function Starting() {
  const { t } = useI18n()
  return (
    <main className="closed starting" role="main">
      <BrandMark size={44} />
      <h1>{t('appName')}</h1>
      <p>{t('starting')}</p>
      <span className="spinner" aria-hidden="true" />
    </main>
  )
}

export function Login({
  onSignedIn,
  canSignUp = false,
  needsCode = false,
}: {
  onSignedIn: (u: User) => void
  /** the server lets anyone open an account */
  canSignUp?: boolean
  /** ... who has the invite code */
  needsCode?: boolean
}) {
  const { t } = useI18n()
  const [creating, setCreating] = useState(false)
  // on a server where anyone signs up, the built-in learner account is not the one to suggest
  const [username, setUsername] = useState(canSignUp ? '' : 'learner')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const request = creating
      ? post<User>('/api/signup', {
          username: username.trim().toLowerCase(),
          password,
          display_name: displayName,
          ...(needsCode && { code }),
        })
      : post<User>('/api/session', { username, password })
    request
      .then(onSignedIn)
      .catch((err: unknown) => {
        if (creating && err instanceof ApiError && err.status === 403) setError(t('wrongInvite'))
        else setError(err instanceof ApiError ? err.message : String(err))
      })
  }
  const title = creating ? t('signUp') : t('signIn')
  return (
    <form className="login panel" onSubmit={submit}>
      <div className="login-head">
        <span className="hero-mark">
          <BrandMark size={32} />
        </span>
        <h2>{title}</h2>
        <p className="lead">{t('loginLead')}</p>
      </div>
      <label>
        {t('username')}
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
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
      <label>
        {t('password')}
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={creating ? 'new-password' : 'current-password'}
          minLength={creating ? 10 : undefined}
        />
      </label>
      {creating && needsCode && (
        <label>
          {t('inviteCode')}
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
            required
          />
        </label>
      )}
      {creating && <p className="muted small">{t('signUpHint')}</p>}
      {error && (
        <div className="notice notice-error" role="alert">
          {error}
        </div>
      )}
      <button type="submit">{title}</button>
      {canSignUp && (
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            setCreating(!creating)
            setError(null)
          }}
        >
          {creating ? t('haveAccount') : t('noAccount')}
        </button>
      )}
    </form>
  )
}

export function Notes({ onOpen }: { onOpen: (ref: string) => void }) {
  const { t } = useI18n()
  const [notes, setNotes] = useState<Note[]>([])
  useEffect(() => {
    void api<Note[]>('/api/notes').then(setNotes)
  }, [])
  if (!notes.length)
    return (
      <EmptyState icon={<NotebookPen size={24} />} title={t('noNotes')}>
        {t('notesHint')}
      </EmptyState>
    )
  return (
    <>
      <div className="page-head">
        <h1>{t('notes')}</h1>
        <span className="count">{notes.length}</span>
      </div>
      <ul className="notes-list">
        {notes.map((n) => (
          <li key={n.id} className="card">
            <button type="button" className="note-ref" onClick={() => onOpen(n.ref)}>
              <bdi>{n.ref}</bdi>
            </button>
            <p dir="auto">{n.body}</p>
            <span className="muted small">{new Date(n.updated_at).toLocaleDateString()}</span>
          </li>
        ))}
      </ul>
    </>
  )
}
