import { useSyncExternalStore } from 'react'

/**
 * How this device shows the texts: their size, and light or dark. Kept in this browser only.
 *
 * `public/display.js` sets the same two attributes on <html> before the first paint, from the same
 * keys, so a page never opens in one size and then jumps to another. A test holds the two together.
 */

export type Theme = 'light' | 'dark'
export type ThemeChoice = 'system' | Theme
export type Size = 'small' | 'normal' | 'large' | 'largest'

export const THEMES: ThemeChoice[] = ['system', 'light', 'dark']
/** each step's scale is in index.css, as --read */
export const SIZES: Size[] = ['small', 'normal', 'large', 'largest']

export const THEME_KEY = 'chavruta-theme'
export const SIZE_KEY = 'chavruta-text-size'

interface Display {
  theme: ThemeChoice
  size: Size
  /** what the device itself asks for, for whoever left the choice to it */
  device: Theme
}

const dark = () =>
  typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null

function saved<T extends string>(key: string, known: readonly T[], otherwise: T): T {
  try {
    return known.find((x) => x === localStorage.getItem(key)) ?? otherwise
  } catch {
    return otherwise // storage unavailable
  }
}

function keep(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* storage unavailable: the choice lasts for this visit */
  }
}

const read = (): Display => ({
  theme: saved(THEME_KEY, THEMES, 'system'),
  size: saved(SIZE_KEY, SIZES, 'normal'),
  device: dark()?.matches ? 'dark' : 'light',
})

let now: Display | null = null
const listeners = new Set<() => void>()

function show(next: Display) {
  now = next
  const page = document.documentElement.dataset
  if (next.theme === 'system') delete page.theme
  else page.theme = next.theme
  if (next.size === 'normal') delete page.size
  else page.size = next.size
  for (const f of listeners) f()
}

const current = () => (now ??= read())

function subscribe(f: () => void) {
  if (!listeners.size) {
    show(read())
    // the device turned dark for the night, or another tab chose
    dark()?.addEventListener?.('change', again)
    window.addEventListener('storage', again)
  }
  listeners.add(f)
  return () => {
    listeners.delete(f)
    if (listeners.size) return
    dark()?.removeEventListener?.('change', again)
    window.removeEventListener('storage', again)
    now = null
  }
}
const again = () => show(read())

/** The choices, and what they come to: `shown` is the theme on the screen, whoever chose it. */
export function useDisplay() {
  const d = useSyncExternalStore(subscribe, current)
  return {
    theme: d.theme,
    size: d.size,
    shown: d.theme === 'system' ? d.device : d.theme,
    setTheme: (theme: ThemeChoice) => {
      keep(THEME_KEY, theme === 'system' ? null : theme)
      show({ ...current(), theme })
    },
    setSize: (size: Size) => {
      keep(SIZE_KEY, size === 'normal' ? null : size)
      show({ ...current(), size })
    },
  }
}

/**
 * Changes the size of the text and keeps the line at the top of the screen where it is: the lines
 * above it grow too, and would push it away.
 */
export function keepingPlace(change: () => void) {
  const under = document.querySelector('.sugya-nav')?.getBoundingClientRect().bottom ?? 0
  const line = [...document.querySelectorAll('.segment')].find(
    (el) => el.getBoundingClientRect().bottom > under,
  )
  const before = line?.getBoundingClientRect().top ?? 0
  change()
  // the daf's title is still on the screen: there is nothing above to make up for
  if (!line || before > window.innerHeight) return
  const back = () => {
    const moved = line.getBoundingClientRect().top - before
    if (Math.abs(moved) > 1) window.scrollBy(0, moved)
  }
  back()
  requestAnimationFrame(back) // a browser that keeps the place itself may have moved it again
}
