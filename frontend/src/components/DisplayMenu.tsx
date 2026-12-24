import { ALargeSmall, MonitorSmartphone, Moon, Sun } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { keepingPlace, SIZES, THEMES, useDisplay, type Size, type ThemeChoice } from '../display'
import { useI18n, type Key } from '../i18n'

const SIZE_NAMES: Record<Size, Key> = {
  small: 'sizeSmall',
  normal: 'sizeNormal',
  large: 'sizeLarge',
  largest: 'sizeLargest',
}
const THEME_NAMES: Record<ThemeChoice, Key> = {
  system: 'themeSystem',
  light: 'themeIsLight',
  dark: 'themeIsDark',
}
const THEME_ICONS = { system: MonitorSmartphone, light: Sun, dark: Moon }

/** The size of the text, and light or dark, one tap from the daf. The daf changes behind the panel
 * as they choose; it stays open until they are done with it. */
export function DisplayMenu() {
  const { t } = useI18n()
  const { size, theme, setSize, setTheme } = useDisplay()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => {
      if (!(e.target instanceof Node && box.current?.contains(e.target))) setOpen(false)
    }
    window.addEventListener('pointerdown', outside)
    return () => window.removeEventListener('pointerdown', outside)
  }, [open])

  return (
    <div
      className="display-menu"
      ref={box}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return
        e.stopPropagation()
        setOpen(false)
        button.current?.focus()
      }}
      onBlur={(e) => {
        // the keyboard went on to something else
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <button
        ref={button}
        type="button"
        className="icon-btn bordered"
        aria-label={t('display')}
        title={t('display')}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <ALargeSmall size={20} aria-hidden="true" />
      </button>
      <div className="display-panel" id={id} hidden={!open}>
        <fieldset>
          <legend>{t('textSize')}</legend>
          <div className="display-choices">
            {SIZES.map((s) => (
              <label key={s}>
                <input
                  type="radio"
                  name={`${id}-size`}
                  checked={size === s}
                  onChange={() => keepingPlace(() => setSize(s))}
                />
                <span className={`display-letter display-${s}`} aria-hidden="true">
                  א
                </span>
                {t(SIZE_NAMES[s])}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>{t('theme')}</legend>
          <div className="display-choices">
            {THEMES.map((x) => {
              const Icon = THEME_ICONS[x]
              return (
                <label key={x}>
                  <input
                    type="radio"
                    name={`${id}-theme`}
                    checked={theme === x}
                    onChange={() => setTheme(x)}
                  />
                  <span className="display-letter">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  {t(THEME_NAMES[x])}
                </label>
              )
            })}
          </div>
        </fieldset>
      </div>
    </div>
  )
}
