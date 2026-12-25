import { Copy, KeyRound, Users } from 'lucide-react'
import { useRef, useState } from 'react'
import { useAccount } from '../account'
import { api, post } from '../api'
import { useAttempt } from '../errors'
import { useI18n } from '../i18n'
import type { AccountRow, ResetLink } from '../types'
import { ErrorNotice } from './ErrorNotice'

/** For the admin: who has an account, and a one-time link for someone who forgot their password. */
export function Accounts() {
  const { t, lang } = useI18n()
  const { user } = useAccount()
  const [accounts, setAccounts] = useState<AccountRow[] | null>(null)
  const [link, setLink] = useState<{ username: string; url: string; until: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const list = useAttempt()
  const making = useAttempt()

  const load = () => list.attempt(() => api<AccountRow[]>('/api/accounts').then(setAccounts))
  const make = (username: string) => {
    setLink(null)
    setCopied(false)
    making.attempt(() =>
      post<ResetLink>(`/api/accounts/${encodeURIComponent(username)}/reset-link`, {}).then((r) =>
        setLink({
          username,
          url: `${window.location.origin}${r.path}`,
          until: new Date(r.expires_at).toLocaleString(lang === 'he' ? 'he-IL' : 'en-GB', {
            weekday: 'long',
            hour: '2-digit',
            minute: '2-digit',
          }),
        }),
      ),
    )
  }
  const box = useRef<HTMLInputElement>(null)
  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      box.current?.select() // no clipboard without HTTPS: it is selected, to copy by hand
    }
  }

  return (
    <details
      className="card accounts"
      onToggle={(e) => {
        if (e.currentTarget.open && !accounts) load()
      }}
    >
      <summary>
        <Users size={18} aria-hidden="true" />
        {t('accounts')}
      </summary>
      <p className="muted small">{t('accountsHint')}</p>
      {list.failed && <ErrorNotice error={list.failed.error} onRetry={list.failed.again} />}
      {making.failed && <ErrorNotice error={making.failed.error} onRetry={making.failed.again} />}
      <ul>
        {accounts?.map((a) => (
          <li key={a.username}>
            <div className="account-row">
              <span>
                <strong>
                  <bdi>{a.username}</bdi>
                </strong>{' '}
                {a.display_name !== a.username && (
                  <span className="muted small" dir="auto">
                    {a.display_name}
                  </span>
                )}{' '}
                {a.role === 'ADMIN' && <span className="badge">{t('roleAdmin')}</span>}
              </span>
              {a.username === user?.username ? (
                <span className="muted small">{t('ownPassword')}</span>
              ) : (
                <button
                  type="button"
                  className="btn secondary"
                  aria-label={t('resetLinkFor').replace('{name}', a.username)}
                  onClick={() => make(a.username)}
                >
                  <KeyRound size={15} aria-hidden="true" />
                  {t('makeResetLink')}
                </button>
              )}
            </div>
            {link?.username === a.username && (
              <div className="reset-link" role="status">
                <p>{t('resetLinkOnce')}</p>
                <input
                  ref={box}
                  type="text"
                  dir="ltr"
                  readOnly
                  value={link.url}
                  aria-label={t('resetLinkFor').replace('{name}', a.username)}
                  onFocus={(e) => e.currentTarget.select()}
                />
                <div className="notice-actions">
                  <button type="button" className="btn" onClick={() => void copy(link.url)}>
                    <Copy size={15} aria-hidden="true" />
                    {copied ? t('copied') : t('copyLink')}
                  </button>
                  <span className="muted small">
                    {t('linkUntil').replace('{time}', link.until)}
                  </span>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </details>
  )
}
