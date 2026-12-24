import { CalendarDays, Search, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { api } from '../api'
import { useI18n } from '../i18n'
import { readPlace, type Option, type Reading } from '../jump'
import { placeLabel } from '../places'
import { fill } from '../strings/daily'
import type { DafYomi, Shas } from '../types'
import { amudLabel, hebrewNumeral } from '../ui'

/**
 * A field where a learner types a daf, the way they would write it, and gets there. A combobox: the
 * likeliest place is marked as they type, Enter goes to it, the arrows move between the others. A
 * tractate fills in its name and then its dapim are offered. Before anything is typed, today's daf.
 */
export function JumpTo({
  shas,
  here,
  onGo,
}: {
  shas: Shas | null
  /** the tractate on the page: a daf typed alone ("לח ב") is in it */
  here?: string | undefined
  onGo: (ref: string) => void
}) {
  const { t, lang } = useI18n()
  const [typed, setTyped] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [today, setToday] = useState<string | null>(null)
  const asked = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const id = useId()

  const reading: Reading = useMemo(
    () => (shas ? readPlace(typed, shas.tractates, here) : { options: [] }),
    [typed, shas, here],
  )
  const options = useMemo((): Option[] => {
    if (typed.trim() || !today || !shas) return reading.options
    const tractate = shas.tractates.find((x) => today.startsWith(`${x.title} `))
    if (!tractate) return []
    return [{ kind: 'amud', tractate, amud: today.slice(tractate.title.length + 1), ref: today }]
  }, [typed, today, shas, reading])

  const name = (x: { title: string; he_title: string }) => (lang === 'he' ? x.he_title : x.title)
  const and = (xs: string[]) => new Intl.ListFormat(lang, { type: 'conjunction' }).format(xs)
  const message = ((): string | null => {
    if (reading.unknown) return t('jumpNoTractate')
    if (reading.unread) {
      const example = `${name(reading.unread)} ${amudLabel(reading.unread.amudim[3] ?? '', lang)}`
      return fill(t('jumpWhichDaf'), { place: example })
    }
    if (!reading.missing) return null
    const { tractates, daf, side } = reading.missing
    const number = lang === 'he' ? hebrewNumeral(daf) : String(daf)
    const [one, ...others] = tractates
    if (!one || others.length)
      return fill(t('jumpNoDafAny'), { daf: number, tractates: and(tractates.map(name)) })
    return fill(t('jumpNoDaf'), {
      place: `${name(one)} ${side ? amudLabel(`${daf}${side}`, lang) : number}`,
      tractate: name(one),
      first: amudLabel(one.amudim[0] ?? '', lang),
      last: amudLabel(one.amudim.at(-1) ?? '', lang),
    })
  })()
  // after "there is no such daf" what is offered is another daf: it is not chosen by itself
  const marked = message && active === 0 ? -1 : message ? active - 1 : active
  const shown = open && (options.length > 0 || message !== null)

  useEffect(() => setActive(0), [typed])
  useEffect(() => {
    list.current?.children[marked]?.scrollIntoView?.({ block: 'nearest' })
  }, [marked])

  const close = () => {
    setOpen(false)
    setActive(0)
  }
  const choose = (o: Option | undefined) => {
    if (!o) return
    if (o.kind === 'tractate') {
      setTyped(`${name(o.tractate)} `)
      input.current?.focus()
      return
    }
    setTyped('')
    close()
    input.current?.blur() // the phone's keyboard goes away; the daf takes the focus
    onGo(o.ref)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const last = options.length - 1 + (message ? 1 : 0)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) return setOpen(true)
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((a) => Math.max(0, Math.min(last, a + step)))
    } else if (e.key === 'Escape') {
      // Escape closes what is on top: first the list, then what was typed
      if (!shown && !typed) return
      e.preventDefault()
      e.stopPropagation()
      if (shown) close()
      else setTyped('')
    }
  }

  const onFocus = () => {
    setOpen(true)
    if (asked.current) return
    asked.current = true
    void api<DafYomi>('/api/daf-yomi')
      .then((d) => setToday(d.open))
      .catch(() => undefined) // without the calendar the field is simply empty
  }

  return (
    <form
      className="jump"
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        if (shown) choose(options[marked])
        else setOpen(true)
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close()
      }}
    >
      <div className="jump-field">
        <Search size={17} aria-hidden="true" className="jump-icon" />
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-label={t('jumpLabel')}
          aria-expanded={shown}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={shown && options[marked] ? `${id}-${marked}` : undefined}
          aria-describedby={`${id}-says`}
          placeholder={t('jumpPlaceholder')}
          value={typed}
          className={typed ? 'jump-typed' : undefined}
          dir={typed ? 'auto' : undefined}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="go"
          maxLength={80}
          onFocus={onFocus}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setTyped(e.target.value)
            setOpen(true)
          }}
          onKeyDown={onKeyDown}
        />
        {typed && (
          <button
            type="button"
            className="icon-btn"
            aria-label={t('jumpClear')}
            title={t('jumpClear')}
            onClick={() => {
              setTyped('')
              input.current?.focus()
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <p className="sr-only" role="status" id={`${id}-says`}>
        {shown &&
          (message ??
            (options.length === 1 ? t('jumpOne') : fill(t('jumpMany'), { n: options.length })))}
      </p>
      <div className="jump-pop" hidden={!shown}>
        {message && (
          <p className="jump-says" aria-hidden="true">
            {message}
          </p>
        )}
        <ul role="listbox" id={`${id}-list`} aria-label={t('jumpOptions')} ref={list}>
          {shown &&
            options.map((o, i) => (
              <li
                key={o.kind === 'amud' ? o.ref : o.tractate.title}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === marked}
                className={o.kind === 'tractate' ? 'jump-tractate' : undefined}
                onMouseDown={(e) => e.preventDefault()} // the field keeps the focus until the choice
                onClick={() => choose(o)}
              >
                {!typed.trim() && <CalendarDays size={16} aria-hidden="true" />}
                {!typed.trim() && <span className="muted">{t('dafYomi')}: </span>}
                <bdi>{o.kind === 'amud' ? placeLabel(o.ref, lang) : name(o.tractate)}</bdi>
              </li>
            ))}
        </ul>
      </div>
    </form>
  )
}
