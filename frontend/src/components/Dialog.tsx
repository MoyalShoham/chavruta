import { X } from 'lucide-react'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useI18n } from '../i18n'

/** A dialog over the screen, which stays as it was. The browser keeps the focus inside it, closes it
 * on Escape and gives the focus back to where it was. */
export function Dialog({
  label,
  onClose,
  children,
}: {
  label: string
  onClose: () => void
  children: ReactNode
}) {
  const { t } = useI18n()
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof el.showModal === 'function') el.showModal()
    else el.setAttribute('open', '') // a browser (or a test) without modal dialogs
    el.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      if (typeof el.close === 'function') el.close()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault() // whoever opened it takes it off the screen
        onClose()
      }}
      onClose={() => {
        if (!ref.current?.open) onClose()
      }}
    >
      <button
        type="button"
        className="icon-btn dialog-close"
        onClick={onClose}
        aria-label={t('close')}
        title={t('close')}
      >
        <X size={18} aria-hidden="true" />
      </button>
      {children}
    </dialog>
  )
}
