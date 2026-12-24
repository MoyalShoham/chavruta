import { Crown, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { ApiError, post } from '../api'
import { useAccount } from '../account'
import { explain, useAttempt } from '../errors'
import { useI18n } from '../i18n'
import { ErrorNotice } from './ErrorNotice'

/** Payments are not set up on this server yet. */
const soon = (e: unknown) =>
  e instanceof ApiError && (e.reason === 'payments' || (e.status === 503 && !e.reason))

/** Why Claude was not asked, or did not answer, in the same words wherever it was asked from: the
 * way to a subscription where that is what is missing, and else what went wrong. */
export function ModelNotice({
  error,
  onRetry,
  reason = 'quota',
}: {
  error: unknown
  onRetry?: () => void
  /** what was asked for: an answer, or a new anatomy */
  reason?: 'quota' | 'anatomy'
}) {
  if (explain(error).plan) return <Upgrade reason={reason} />
  return <ErrorNotice error={error} asked {...(onRetry && { onRetry })} />
}

/** Shown where a free account reaches what needs a subscription: its quota, or a new anatomy. */
export function Upgrade({ reason }: { reason: 'quota' | 'anatomy' }) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const { failed, attempt } = useAttempt()
  const subscribe = () => {
    setBusy(true)
    attempt(() =>
      post<{ url: string }>('/api/billing/checkout', {})
        .then(({ url }) => window.location.assign(url))
        .catch((e: unknown) => {
          setBusy(false)
          throw e
        }),
    )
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
        {failed &&
          (soon(failed.error) ? (
            <p className="muted small">{t('paymentsSoon')}</p>
          ) : (
            <ErrorNotice error={failed.error} onRetry={failed.again} />
          ))}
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
  const [failed, setFailed] = useState<unknown>(null)
  if (!user?.plan || (user.subscriber && !user.can_manage)) return null
  const go = () =>
    void post<{ url: string }>(
      user.subscriber ? '/api/billing/portal' : '/api/billing/checkout',
      {},
    )
      .then(({ url }) => window.location.assign(url))
      .catch(setFailed)
  return (
    <button
      type="button"
      className="lang-btn plan-btn"
      onClick={go}
      disabled={soon(failed)}
      title={failed === null ? undefined : t(explain(failed).key)}
    >
      <Crown size={16} aria-hidden="true" />
      {soon(failed)
        ? t('paymentsSoon')
        : t(failed !== null ? 'tryAgain' : user.subscriber ? 'manageSubscription' : 'subscribe')}
    </button>
  )
}
