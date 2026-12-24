import { useRef, useState } from 'react'

/**
 * One dialog at a time over a screen that stays as it is. Opening it adds an entry to the browser's
 * history, so Back on a phone closes the dialog and does not leave the daf behind it.
 */
export function useOverlay<T>() {
  const [shown, setShown] = useState<T | null>(null)
  const entry = useRef<'none' | 'open' | 'leaving'>('none')
  return {
    shown,
    open: (what: T) => {
      if (entry.current === 'none') window.history.pushState(null, '')
      entry.current = 'open'
      setShown(what)
    },
    close: () => {
      setShown(null)
      if (entry.current !== 'open') return
      entry.current = 'leaving'
      window.history.back()
    },
    /** For the app's popstate listener: true when the entry that was left is the dialog's own. */
    wentBack: () => {
      if (entry.current === 'none') return false
      entry.current = 'none'
      setShown(null)
      return true
    },
  }
}
