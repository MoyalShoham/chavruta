import { Crown, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { ApiError, post } from '../api'
import { useAccount } from '../account'
import { useI18n } from '../i18n'

/** Shown where a free account reaches what needs a subscription: its quota, or a new anatomy. */
export function Upgrade({ reason }: { reason: 'quota' | 'anatomy' }) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const subscribe = () => {
    setBusy(true)
    setError(null)
    post<{ url: string }>('/api/billing/checkout', {})
      .then(({ url }) => window.location.assign(url))
      .catch((e: unknown) => {
        setError(e instanceof ApiError && e.status === 503 ? t('paymentsSoon') : String(e))
        setBusy(false)
      })
  }
  return (
    <div className="notice upgrade" role="alert">
      <Crown size={18} aria-hidden="true" />
      <div>
        <p>{reason === 'quota' ? t('quotaUsedUp') : t('anatomyForSubscribers')}</p>
        <p className="muted small">{t('freeIncludes')}</p>
        <button type="button" onClick={subscribe} disabled={busy}>
          {t('subscribe')}
        </button>
        {error && <p className="muted small">{error}</p>}
      </div>
    </div>
  )
}

/** "2 of 3 free questions left today", for a free account; nothing for a subscriber. */
export function QuotaLine() {
  const { t } = useI18n()
  const { user } = useAccount()
  const usage = user?.usage
  if (!usage) return null
  return (
    <p className="muted small quota" role="status">
      <Sparkles size={13} aria-hidden="true" />
      {t('freeLeft')
        .replace('{left}', String(usage.left))
        .replace('{total}', String(Math.min(usage.per_day, usage.per_month)))}
    </p>
  )
}

/** The account's plan in the header: a way to subscribe, or to manage the subscription. */
export function PlanButton() {
  const { t } = useI18n()
  const { user } = useAccount()
  const [unavailable, setUnavailable] = useState(false)
  if (!user?.plan || (user.subscriber && !user.can_manage)) return null
  const go = () =>
    void post<{ url: string }>(
      user.subscriber ? '/api/billing/portal' : '/api/billing/checkout',
      {},
    )
      .then(({ url }) => window.location.assign(url))
      .catch(() => setUnavailable(true))
  return (
    <button
      type="button"
      className="lang-btn plan-btn"
      onClick={go}
      disabled={unavailable}
      title={unavailable ? t('paymentsSoon') : undefined}
    >
      <Crown size={16} aria-hidden="true" />
      {unavailable ? t('paymentsSoon') : user.subscriber ? t('manageSubscription') : t('subscribe')}
    </button>
  )
}
