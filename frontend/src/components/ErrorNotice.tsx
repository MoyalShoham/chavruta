import { CircleAlert, LogIn, RotateCw } from 'lucide-react'
import { useAccount } from '../account'
import { explain } from '../errors'
import { useI18n } from '../i18n'

/** What went wrong and what to do about it, in the learner's words, with a button where one helps.
 * A form that has its own button to send it again passes no `onRetry`. */
export function ErrorNotice({
  error,
  onRetry,
  lead,
  asked = false,
}: {
  error: unknown
  onRetry?: () => void
  /** what did not happen, where the cause alone does not say it: "The report was not sent." */
  lead?: string
  /** Claude was asked for this, so a free account wants to know whether it was counted */
  asked?: boolean
}) {
  const { t } = useI18n()
  const { user, guest, signIn } = useAccount()
  const { key, retry, signIn: signingInHelps, uncounted } = explain(error)
  const says = [lead, t(key), asked && uncounted && user?.usage && t('notCounted')]
  return (
    <div className="notice notice-error" role="alert">
      <CircleAlert size={18} aria-hidden="true" />
      <div className="notice-body">
        <p>{says.filter(Boolean).join(' ')}</p>
        {(onRetry && retry) || (signingInHelps && signIn) ? (
          <div className="notice-actions">
            {onRetry && retry && (
              <button type="button" className="btn secondary" onClick={onRetry}>
                <RotateCw size={15} aria-hidden="true" />
                {t('tryAgain')}
              </button>
            )}
            {signingInHelps && signIn && (
              <button
                type="button"
                className="btn secondary"
                onClick={() => signIn(guest ? undefined : onRetry)}
              >
                <LogIn size={15} className="flip-rtl" aria-hidden="true" />
                {t('signIn')}
              </button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  )
}
