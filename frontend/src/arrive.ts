import { useEffect, useLayoutEffect, useRef } from 'react'

/** What a learner came to a daf for: its beginning, a line of it, or a step of its anatomy. */
export interface Arrival {
  at: 'daf' | 'line' | 'step'
  /** the line, by its reference: "Berakhot 37b:5" */
  line?: string
  /** leave the focus where it is: on "next", or on a list they are moving through by keyboard */
  quiet?: boolean
}

const TOUCHES = ['pointerdown', 'wheel', 'touchmove', 'keydown'] as const

/**
 * Brings what the learner came for into view, and the focus to it, once the page has it. What is above
 * it can still be filling in (an anatomy that arrives after the text), so it is brought back until
 * their first touch; from then on the page is theirs.
 *
 * `target` is the id of the element, `otherwise` the one to show while it is not there. `page` changes
 * whenever something on the page does; nothing moves while it is null (the daf is still being read).
 */
export function useArrival(
  arrival: Arrival | null,
  target: string,
  otherwise: string,
  page: string | null,
) {
  const waiting = useRef(false)
  // a touch while the daf is still on its way is not yet about the page
  const shown = useRef(false)
  useLayoutEffect(() => {
    waiting.current = arrival !== null
    shown.current = false
  }, [arrival])
  useEffect(() => {
    const stop = () => {
      if (shown.current) waiting.current = false
    }
    for (const kind of TOUCHES) window.addEventListener(kind, stop, { passive: true })
    return () => {
      for (const kind of TOUCHES) window.removeEventListener(kind, stop)
    }
  }, [])
  // as the page changes, not after: the daf is never seen at one place and then at another
  useLayoutEffect(() => {
    if (!waiting.current || page === null) return
    shown.current = true
    const el = document.getElementById(target) ?? document.getElementById(otherwise)
    el?.scrollIntoView?.({ block: 'start' })
    if (!arrival?.quiet) el?.focus({ preventScroll: true })
  }, [arrival, target, otherwise, page])
}
