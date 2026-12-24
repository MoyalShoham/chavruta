/**
 * A one-time link to a new password is /reset#TOKEN. The part after # is never sent to a server, so
 * the token reaches no access log and no Referer header; it leaves the address bar once it is read.
 */

export const isReset = () => window.location.pathname.replace(/\/+$/, '') === '/reset'

export const tokenInAddress = () => (isReset() ? window.location.hash.slice(1) : '')

export const forgetToken = () => window.history.replaceState(null, '', '/reset')
