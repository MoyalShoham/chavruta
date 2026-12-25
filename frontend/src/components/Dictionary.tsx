import { BookA, MousePointerClick, X } from 'lucide-react'
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import { useAccount } from '../account'
import { api, query } from '../api'
import { useI18n, type Key } from '../i18n'
import { placeLabel } from '../places'
import type { WordLookup, WordRun } from '../types'
import { ErrorNotice } from './ErrorNotice'

/**
 * A Hebrew or Aramaic word with its niqqud, and the geresh or gershayim of an abbreviation (א״ל,
 * גמ׳, ר', also as ASCII quotes). Maqaf, paseq and sof pasuq end a word, as in the backend.
 */
const LETTER =
  '[\\u0591-\\u05bd\\u05bf\\u05c1\\u05c2\\u05c4\\u05c5\\u05c7א-ת\\ufb1d-\\ufb4f\\u034f]'
const WORD = new RegExp(`(${LETTER}+(?:["'׳״]${LETTER}+)*['׳]?)`)

/** The id of the line that tells a screen reader what the words of a passage do. */
export const WORD_HELP = 'word-help'

/** Which word is open: the passage it stands in, and which of its words it is. */
export interface OpenWord {
  word: string
  ref: string
  n: number
  /** the word on the page, to go back to when the card closes */
  el: HTMLElement
}

interface Piece {
  at: number
  text: string
  /** which word of the text this is; null for what stands between words */
  n: number | null
}

function pieces(text: string): Piece[] {
  let at = 0
  return text.split(WORD).map((part, i) => {
    const piece = { at, text: part, n: i % 2 === 1 ? (i - 1) / 2 : null }
    at += part.length
    return piece
  })
}

interface WordTextProps {
  text: string
  refName: string
  /** a phrase of the text to mark */
  mark?: string | undefined
  markClass?: string | undefined
  /** the word of this text that is open in the dictionary */
  openAt?: number | undefined
  onOpen: (w: OpenWord) => void
}

/**
 * Text whose words open in the dictionary, by a tap or from the keyboard. The whole text is one tab
 * stop, so a daf does not take hundreds of tabs; the arrow keys move from word to word in it.
 */
export const WordText = memo(function WordText({
  text,
  refName,
  mark,
  markClass,
  openAt,
  onOpen,
}: WordTextProps) {
  const parts = useMemo(() => pieces(text), [text])
  const count = (parts.length - 1) / 2
  const [stop, setStop] = useState(0)
  const box = useRef<HTMLSpanElement>(null)
  const word = (n: number) => parts[2 * n + 1]?.text ?? ''

  const open = (target: EventTarget | null) => {
    const el = (target as HTMLElement | null)?.closest?.<HTMLElement>('[data-n]')
    if (!el) return
    const n = Number(el.dataset['n'])
    setStop(n)
    onOpen({ word: word(n), ref: refName, n, el })
  }
  const onClick = (e: MouseEvent<HTMLElement>) => {
    const selection = window.getSelection?.()
    if (selection && !selection.isCollapsed) return // the end of a selection, not a tap
    open(e.target)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      open(e.target)
      return
    }
    // the text runs from right to left
    const to = { ArrowLeft: stop + 1, ArrowRight: stop - 1, Home: 0, End: count - 1 }[e.key]
    if (to === undefined || e.altKey || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    const n = Math.max(0, Math.min(count - 1, to))
    setStop(n)
    box.current?.querySelector<HTMLElement>(`[data-n="${n}"]`)?.focus()
  }

  const at = mark ? text.indexOf(mark) : -1
  const end = at + (mark?.length ?? 0)
  /** the text from one place to another; a word cut by the mark still opens whole */
  const range = (from: number, to: number) =>
    parts.map((p) => {
      const part = p.text.slice(Math.max(0, from - p.at), Math.max(0, to - p.at))
      if (!part) return null
      if (p.n === null) return part
      const first = p.at >= from
      return (
        <span
          key={`${from}-${p.n}`}
          className={p.n === openAt ? 'word word-on' : 'word'}
          data-n={p.n}
          tabIndex={first && p.n === stop ? 0 : -1}
          role={first && p.n === stop ? 'button' : undefined}
          aria-describedby={first && p.n === stop ? WORD_HELP : undefined}
        >
          {part}
        </span>
      )
    })
  return (
    <span className="words" ref={box} onClick={onClick} onKeyDown={onKeyDown}>
      {at < 0 ? (
        range(0, text.length)
      ) : (
        <>
          {range(0, at)}
          <mark className={markClass}>{range(at, end)}</mark>
          {range(end, text.length)}
        </>
      )}
    </span>
  )
})

function sefariaUrl(ref: string) {
  return 'https://www.sefaria.org/' + ref.replace(/ /g, '_').replace(/:/g, '.')
}

function Runs({ runs }: { runs: WordRun[] }) {
  const { lang } = useI18n()
  return (
    <>
      {runs.map((r, i) => {
        const body = r.i ? <i>{r.text}</i> : r.text
        return r.ref ? (
          <a
            key={i}
            href={sefariaUrl(r.ref)}
            target="_blank"
            rel="noreferrer"
            title={placeLabel(r.ref, lang)}
          >
            {body}
          </a>
        ) : (
          <span key={i}>{body}</span>
        )
      })}
    </>
  )
}

const LEXICONS: Record<string, Key> = {
  'Jastrow Dictionary': 'lexJastrow',
  'BDB Dictionary': 'lexBdb',
  'BDB Aramaic Dictionary': 'lexBdbAramaic',
  'Klein Dictionary': 'lexKlein',
}

/** Says once that the words can be tapped, until the learner has opened one. */
export function WordHint() {
  const { t } = useI18n()
  return (
    <p className="word-hint">
      <MousePointerClick size={18} aria-hidden="true" />
      <span>{t('wordHint')}</span>
    </p>
  )
}

/** The dictionary card: the entries for the last word opened, Jastrow first. */
export function WordCard({ open, onClose }: { open: OpenWord; onClose: () => void }) {
  const { t } = useI18n()
  const { session } = useAccount()
  const { word, ref: refName, el } = open
  const [found, setFound] = useState<WordLookup | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [tries, setTries] = useState(0)
  const card = useRef<HTMLElement>(null)
  const title = useId()

  useEffect(() => {
    let live = true
    setFound(null)
    setError(null)
    api<WordLookup>(`/api/words?${query({ word, ref: refName })}`)
      .then((x) => live && setFound(x))
      .catch((e: unknown) => live && setError(e))
    return () => {
      live = false
    }
  }, [word, refName, tries])
  // a guest who reached the limit, or whose session ended, signed in: the word is looked up now
  useEffect(() => {
    if (error !== null) setTries((n) => n + 1)
  }, [session])

  // the reader goes back to the word they came from
  const close = useCallback(() => {
    onClose()
    el.focus({ preventScroll: true })
  }, [onClose, el])

  useEffect(() => {
    // Escape closes what is on top: not the card under a dialog
    const onKey = (e: globalThis.KeyboardEvent) =>
      e.key === 'Escape' && !document.querySelector('dialog[open]') && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  useLayoutEffect(() => card.current?.focus({ preventScroll: true }), [el])

  // The card lies over the foot of the page: a word under it moves up into view.
  useEffect(() => {
    const over = card.current?.getBoundingClientRect()
    const under = el.getBoundingClientRect()
    if (!over || !over.height || over.top > under.bottom) return
    if (over.left < under.right && over.right > under.left)
      window.scrollBy({ top: under.bottom - over.top + 24 })
  }, [el, found, error])

  const name = (lexicon: string) => {
    const key = LEXICONS[lexicon]
    return key ? t(key) : lexicon
  }

  return (
    <section
      ref={card}
      className="word-card card"
      role="dialog"
      aria-labelledby={title}
      tabIndex={-1}
    >
      <header className="word-card-head">
        <BookA size={18} aria-hidden="true" />
        <h3 id={title}>
          <span className="sr-only">{t('dictionary')}: </span>
          <bdi lang="he">{word}</bdi>
        </h3>
        <button
          type="button"
          className="icon-btn"
          aria-label={t('close')}
          title={t('close')}
          onClick={close}
        >
          <X size={18} />
        </button>
      </header>
      <div className="word-card-body" aria-live="polite" aria-busy={!found && error === null}>
        {error !== null && <ErrorNotice error={error} onRetry={() => setTries((n) => n + 1)} />}
        {!found && error === null && <p className="muted small">{t('lookingUp')}</p>}
        {found?.abbreviation && <p className="muted">{t('abbreviation')}</p>}
        {found && !found.abbreviation && found.entries.length === 0 && (
          <p className="muted">
            {t('noEntry')}{' '}
            <a
              href={`https://www.sefaria.org/search?${query({ q: found.letters, tab: 'text' })}`}
              target="_blank"
              rel="noreferrer"
            >
              {t('searchSefaria')}
            </a>
          </p>
        )}
        {found?.entries.map((e, i) => (
          <article key={i} className="word-entry">
            <div className="word-entry-head">
              <bdi className="headword" lang="he">
                {e.headword}
              </bdi>
              <span className="muted small">{name(e.lexicon)}</span>
              <span className="license">{e.license}</span>
            </div>
            <ol className="senses" dir="ltr" lang="en">
              {e.senses.map((s, j) => (
                <li key={j} style={{ marginInlineStart: `${Math.min(s.depth, 4) * 14}px` }}>
                  {s.number && <span className="sense-label">{s.number}.</span>}
                  {s.grammar && <span className="sense-label">{s.grammar}</span>}
                  {s.form && <span className="sense-label">{s.form}</span>}
                  {s.runs && <Runs runs={s.runs} />}
                </li>
              ))}
            </ol>
          </article>
        ))}
        {found && found.skipped.length > 0 && (
          <p className="attribution">
            <span className="not-shown">
              {t('notShown')}{' '}
              {found.skipped.map((x) => (
                <span key={x.lexicon}>
                  <bdi>{name(x.lexicon)}</bdi>{' '}
                  {x.license !== 'unknown' && <span className="license">{x.license}</span>}
                </span>
              ))}
            </span>
          </p>
        )}
      </div>
    </section>
  )
}
