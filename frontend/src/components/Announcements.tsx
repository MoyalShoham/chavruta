import { Megaphone } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useAccount } from '../account'
import { del, post } from '../api'
import { useAttempt } from '../errors'
import { useI18n } from '../i18n'
import { day } from '../legal'
import { remember, remembered } from '../remember'
import type { Announcement } from '../types'
import { ErrorNotice } from './ErrorNotice'

/** The words of an announcement: a closing by its day, and then what the admin wrote. */
function Words({ of: a }: { of: Announcement }) {
  const { t } = useI18n()
  return (
    <>
      {a.closes_on && (
        <p>
          <strong>{t('closesOn').replace('{day}', day(a.closes_on))}</strong> {t('closesCopy')}
        </p>
      )}
      {a.body && (
        <p className="announced" dir="auto">
          {a.body}
        </p>
      )}
    </>
  )
}

/** What the admin announced, above every screen. A change goes once this person has read it, on this
 * browser; a closing stays until the end. */
export function Announcements({ all }: { all: Announcement[] }) {
  const { t } = useI18n()
  const { user } = useAccount()
  // whoever uses the same computer next has not read it
  const key = (id: number) => `chavruta-announced-${id}-${user?.id ?? 'guest'}`
  const [read, setRead] = useState<string[]>([])
  const unread = all.filter(
    (a) => a.closes_on || !(read.includes(key(a.id)) || remembered(key(a.id))),
  )
  return unread.map((a) => (
    <section
      key={a.id}
      className={a.closes_on ? 'notice announcement closing' : 'notice announcement'}
      aria-label={t('announcement')}
    >
      <Megaphone size={16} className="flip-rtl" aria-hidden="true" />
      <div className="notice-body">
        <Words of={a} />
        {!a.closes_on && (
          <div className="notice-actions">
            <button
              type="button"
              className="btn secondary"
              onClick={() => {
                remember(key(a.id))
                setRead([...read, key(a.id)])
              }}
            >
              {t('gotIt')}
            </button>
          </div>
        )}
      </div>
    </section>
  ))
}

/** For the admin: announcing a change or a closing to everyone, and taking it down. */
export function Announce({ all, onChanged }: { all: Announcement[]; onChanged: () => void }) {
  const { t } = useI18n()
  const [body, setBody] = useState('')
  const [closing, setClosing] = useState(false)
  const [closesOn, setClosesOn] = useState('')
  const [busy, setBusy] = useState(false)
  const { failed, attempt } = useAttempt()

  const run = (action: () => Promise<unknown>) =>
    attempt(() => {
      setBusy(true)
      return action()
        .then(onChanged)
        .finally(() => setBusy(false))
    })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(() =>
      post('/api/announcements', { body, closes_on: closing ? closesOn : null }).then(() => {
        setBody('')
        setClosing(false)
        setClosesOn('')
      }),
    )
  }
  return (
    <details className="card accounts">
      <summary>
        <Megaphone size={18} className="flip-rtl" aria-hidden="true" />
        {t('announceTitle')}
      </summary>
      <p className="muted small">{t('announceHint')}</p>
      {all.length > 0 && (
        <ul>
          {all.map((a) => (
            <li key={a.id}>
              <div className="account-row">
                <div>
                  <Words of={a} />
                </div>
                <button
                  type="button"
                  className="btn secondary"
                  disabled={busy}
                  onClick={() => run(() => del(`/api/announcements/${a.id}`))}
                >
                  {t('takeDown')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form className="announce" onSubmit={submit}>
        <label>
          {t('announceWords')}
          <textarea
            dir="auto"
            rows={3}
            maxLength={1000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={closing} onChange={(e) => setClosing(e.target.checked)} />
          {t('announceClosing')}
        </label>
        {closing && (
          <label>
            {t('announceDay')}
            <input
              type="date"
              dir="ltr"
              value={closesOn}
              onChange={(e) => setClosesOn(e.target.value)}
            />
          </label>
        )}
        {failed && <ErrorNotice error={failed.error} />}
        <button
          type="submit"
          className="btn"
          disabled={busy || !(closing ? closesOn : body.trim())}
        >
          {t('announceNow')}
        </button>
      </form>
    </details>
  )
}
