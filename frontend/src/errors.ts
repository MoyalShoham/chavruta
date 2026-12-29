import { useState } from 'react'
import { ApiError } from './api'
import type { Key } from './i18n'

/** What a failure says to a learner, and whether doing the same again can help. */
export interface Explanation {
  key: Key
  retry?: boolean
  /** signing in helps: the session ended, or a guest reached the limit */
  signIn?: boolean
  /** the wording itself was the problem, so it goes back to the box to be changed */
  edit?: boolean
  /** a question to Claude that failed this way does not count against the free quota */
  uncounted?: boolean
  /** it takes a subscription, which the notice offers (ModelNotice) */
  plan?: boolean
}

/** By the server's `reason` (backend/src/chavruta/problems.py and api.py). A backend test checks that
 * every reason the server gives is here. */
const REASONS: Record<string, Explanation> = {
  offline: { key: 'errOffline', retry: true },
  server_down: { key: 'errServerDown', retry: true },
  sign_in: { key: 'errSignIn', signIn: true },
  wrong_credentials: { key: 'errCredentials' },
  too_many_attempts: { key: 'errAttempts' },
  signup_closed: { key: 'errSignupClosed' },
  wrong_invite: { key: 'wrongInvite' },
  consent: { key: 'errConsent' },
  username_taken: { key: 'errUsernameTaken' },
  username_rules: { key: 'errUsernameRules' },
  password_rules: { key: 'errPasswordRules' },
  wrong_password: { key: 'errWrongPassword' },
  account_kept: { key: 'errAccountKept' },
  subscription_open: { key: 'errSubscriptionOpen' },
  closing_too_soon: { key: 'errClosingTooSoon', edit: true },
  reset_link: { key: 'errResetLink' },
  own_reset_link: { key: 'ownPassword' },
  admin_only: { key: 'needLibrary' },
  quota: { key: 'quotaUsedUp', plan: true },
  subscription: { key: 'anatomyForSubscribers', plan: true },
  budget: { key: 'budgetUsedUp' },
  call_limit: { key: 'errCallLimit' },
  still_answering: { key: 'errStillAnswering', retry: true },
  model_busy: { key: 'errModelBusy', retry: true, uncounted: true },
  model_timeout: { key: 'errModelTimeout', retry: true, uncounted: true },
  model_unreachable: { key: 'errModelUnreachable', retry: true, uncounted: true },
  model_unavailable: { key: 'errModelUnavailable', uncounted: true },
  model_rejected: { key: 'errModelRejected', edit: true, uncounted: true },
  model_answer: { key: 'errModelAnswer', retry: true, uncounted: true },
  anatomy_failed: { key: 'errAnatomyFailed', retry: true },
  samples_only: { key: 'errSamplesOnly', uncounted: true },
  no_model: { key: 'errNoModel', uncounted: true },
  no_anatomy: { key: 'errNoAnatomy' },
  reports_waiting: { key: 'reportsWaiting' },
  dictionary: { key: 'noDictionary', retry: true },
  not_a_word: { key: 'errNotAWord' },
  sefaria: { key: 'errSefaria', retry: true, uncounted: true },
  no_open_text: { key: 'errNoOpenText' },
  not_in_library: { key: 'errNotInLibrary' },
  guest_limit: { key: 'errGuestLimit', retry: true, signIn: true },
  guest_busy: { key: 'errGuestBusy', retry: true },
  payments: { key: 'paymentsSoon' },
  payments_down: { key: 'errPaymentsDown', retry: true },
  already_subscribed: { key: 'errAlreadySubscribed' },
  step_saved: { key: 'errStepSaved' },
  not_found: { key: 'errNotFound' },
  invalid: { key: 'errInvalid', edit: true },
}

/** For an answer with no reason: one that came from a proxy, or from a route that gives none. */
function byStatus(status: number): string | null {
  if (status === 401) return 'sign_in'
  if (status === 402) return 'quota'
  if (status === 404) return 'not_found'
  if (status === 400 || status === 413 || status === 422) return 'invalid'
  // Cloudflare's own, in front of a server at home: 524 is an answer that takes more than it waits for,
  // which is still being written; the rest of the 52x, and 530, are a server it cannot reach.
  if (status === 524) return 'still_answering'
  if (status === 502 || status === 503 || status === 504) return 'server_down'
  if (status >= 520 && status <= 530) return 'server_down'
  return null
}

/** The server's own text is for whoever runs it, so it is never what the learner reads. */
export function explain(error: unknown): Explanation {
  if (error instanceof ApiError) {
    const known = REASONS[error.reason ?? ''] ?? REASONS[byStatus(error.status) ?? '']
    if (known) return known
    if (error.status === 429) return { key: 'errSlowDown', retry: true }
  }
  return { key: 'errUnknown', retry: true }
}

export const isReason = (error: unknown, reason: string) =>
  error instanceof ApiError && error.reason === reason

/** Runs a request and keeps its failure to show, with a way to run the same request again. */
export function useAttempt() {
  const [failed, setFailed] = useState<{ error: unknown; again: () => void } | null>(null)
  const attempt = (action: () => Promise<unknown>) => {
    setFailed(null)
    action().catch((error: unknown) => setFailed({ error, again: () => attempt(action) }))
  }
  return { failed, attempt, reset: () => setFailed(null) }
}
