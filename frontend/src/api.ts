import type { ClosedStatus } from './types'

export class ApiError extends Error {
  status: number
  closed: ClosedStatus | null
  /** a machine-readable cause, where the server gives one ("budget"), or "offline": errors.ts has the
   * words for each. `message` is the server's own text, for a log and not for the learner. */
  reason: string | null

  constructor(
    status: number,
    message: string,
    closed: ClosedStatus | null = null,
    reason: string | null = null,
  ) {
    super(message)
    this.status = status
    this.closed = closed
    this.reason = reason
  }
}

/** on what a guest may read: "guest" when that is how it was read (guests.py) */
const VIEWER = 'X-Chavruta-Viewer'

type ClosedListener = (status: ClosedStatus) => void
const closedListeners = new Set<ClosedListener>()

/** Called when any request comes back 423: the app closes for Shabbat or Yom Tov at once. */
export function onClosed(listener: ClosedListener): () => void {
  closedListeners.add(listener)
  return () => closedListeners.delete(listener)
}

type GuestListener = (refused: boolean) => void
const guestListeners = new Set<GuestListener>()

/** Called when the server took a request for one of someone who is not signed in: it refused it for
 * that (`refused`), or answered as it does a guest, with nothing personal. */
export function onTakenForGuest(listener: GuestListener): () => void {
  guestListeners.add(listener)
  return () => guestListeners.delete(listener)
}

/** A name for one question. It is sent again with the question when the connection breaks, and the
 * server then gives the answer it already has, and counts it once. (Not crypto.randomUUID, which a
 * browser has only over https.) */
export const newRequestId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = init.method ?? 'GET'
  const headers = new Headers(init.headers)
  if (method !== 'GET') headers.set('X-Chavruta-Client', 'web')
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  let response: Response
  try {
    response = await fetch(path, { ...init, headers, credentials: 'same-origin' })
  } catch (e) {
    // no answer at all: the network is down, or the server is
    throw new ApiError(0, e instanceof Error ? e.message : String(e), null, 'offline')
  }
  // not of /api/me, which is how the listener finds out for certain
  if (path !== '/api/me' && (response.status === 401 || response.headers.get(VIEWER) === 'guest'))
    guestListeners.forEach((l) => l(response.status === 401))
  if (response.status === 204) return undefined as T
  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    body = null
  }
  if (!response.ok) {
    const detail =
      body && typeof body === 'object' && 'detail' in body
        ? String((body as { detail: unknown }).detail)
        : `HTTP ${response.status}`
    if (response.status === 423) {
      const closed = body as ClosedStatus
      closedListeners.forEach((l) => l({ ...closed, closed: true }))
      throw new ApiError(423, detail, closed)
    }
    const reason =
      body && typeof body === 'object' && 'reason' in body
        ? String((body as { reason: unknown }).reason)
        : null
    throw new ApiError(response.status, detail, null, reason)
  }
  return body as T
}

export const post = <T>(path: string, data: unknown) =>
  api<T>(path, { method: 'POST', body: JSON.stringify(data) })
export const put = <T>(path: string, data: unknown) =>
  api<T>(path, { method: 'PUT', body: JSON.stringify(data) })
export const del = (path: string) => api<void>(path, { method: 'DELETE' })

export const query = (params: Record<string, string>) => new URLSearchParams(params).toString()
