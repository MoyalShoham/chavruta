/**
 * The address of each screen, so that a daf, its anatomy and a step in it can be linked to and
 * shared: /daf/Berakhot_37b?step=3. The server sends index.html for any path (nginx try_files).
 */

export type Tab = 'ask' | 'learn' | 'study' | 'notes' | 'corpus'

export interface Route {
  tab: Tab
  /** the daf or section on the Text screen, as the API names it: "Berakhot 37b" */
  ref?: string
  /** the step of the anatomy's give-and-take, counted from 0 (from 1 in the address) */
  step?: number
  /** play the sugya on arrival: a link that shows it working */
  play?: boolean
}

const PATHS: Record<Tab, string> = {
  ask: '',
  learn: 'daf',
  study: 'study',
  notes: 'notes',
  corpus: 'library',
}

const TABS = Object.fromEntries(Object.entries(PATHS).map(([tab, path]) => [path, tab])) as Record<
  string,
  Tab
>

/** "/daf/Berakhot_37b" + "?step=3" -> { tab: 'learn', ref: 'Berakhot 37b', step: 2 } */
export function parseRoute(pathname: string, search = ''): Route {
  const [head = '', ...rest] = pathname.split('/').filter(Boolean)
  const tab = TABS[head] ?? 'ask'
  if (tab !== 'learn') return { tab }
  let ref: string | undefined
  try {
    ref = decodeURIComponent(rest.join('/')).replace(/_/g, ' ').trim() || undefined
  } catch {
    ref = undefined
  }
  const n = Number(new URLSearchParams(search).get('step'))
  const step = Number.isInteger(n) && n >= 1 ? n - 1 : undefined
  const play = new URLSearchParams(search).get('play') === '1'
  return {
    tab,
    ...(ref ? { ref } : {}),
    ...(step !== undefined ? { step } : {}),
    ...(play ? { play } : {}),
  }
}

/** { tab: 'learn', ref: 'Berakhot 37b', step: 2 } -> "/daf/Berakhot_37b?step=3" */
export function formatRoute(route: Route): string {
  const base = `/${PATHS[route.tab]}`
  if (route.tab !== 'learn' || !route.ref) return base
  const path = `${base}/${encodeURIComponent(route.ref.replace(/ /g, '_'))}`
  const q = new URLSearchParams()
  if (route.step !== undefined && route.step > 0) q.set('step', String(route.step + 1))
  if (route.play) q.set('play', '1')
  return q.size ? `${path}?${q.toString()}` : path
}

export function currentRoute(): Route {
  return parseRoute(window.location.pathname, window.location.search)
}

/**
 * Puts `route` in the address bar. A new screen or daf is a new history entry, so Back returns to
 * it; a step within the same daf replaces the entry, so Back does not walk through every step.
 */
export function goTo(route: Route, how: 'push' | 'replace' = 'push') {
  const url = formatRoute(route)
  if (url === `${window.location.pathname}${window.location.search}`) return
  if (how === 'push') window.history.pushState(null, '', url)
  else window.history.replaceState(null, '', url)
}
