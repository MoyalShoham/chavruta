import { BookA, X } from 'lucide-react'
import { useEffect, useState, type MouseEvent } from 'react'
import { api, ApiError, query } from '../api'
import { useI18n } from '../i18n'
import type { WordLookup, WordRun } from '../types'

/** A Hebrew or Aramaic word, with its niqqud and the geresh or gershayim inside it. */
const WORD = /([֑-ׇא-ת׳״]+(?:["'][א-ת]+)*)/

/** The word a click landed on, if it landed on one and did not end a selection. */
export function clickedWord(e: MouseEvent<HTMLElement>): string | null {
  const selection = window.getSelection?.()
  if (selection && !selection.isCollapsed) return null
  const target = e.target as HTMLElement | null
  return target?.closest?.('[data-w]')?.getAttribute('data-w') ?? null
}

function words(text: string, keyPrefix: string) {
  return text.split(WORD).map((part, i) =>
    i % 2 === 1 ? (
      <span key={`${keyPrefix}${i}`} className="word" data-w={part}>
        {part}
      </span>
    ) : (
      part
    ),
  )
}

/** Text whose words open in the dictionary on a click, with an optional marked phrase. */
export function WordText({
  text,
  mark,
  markClass,
}: {
  text: string
  mark?: string | undefined
  markClass?: string
}) {
  const at = mark ? text.indexOf(mark) : -1
  if (!mark || at < 0) return <>{words(text, 'w')}</>
  return (
    <>
      {words(text.slice(0, at), 'a')}
      <mark className={markClass}>{words(mark, 'm')}</mark>
      {words(text.slice(at + mark.length), 'z')}
    </>
  )
}

function sefariaUrl(ref: string) {
  return 'https://www.sefaria.org/' + ref.replace(/ /g, '_').replace(/:/g, '.')
}

function Runs({ runs }: { runs: WordRun[] }) {
  return (
    <>
      {runs.map((r, i) => {
        const body = r.i ? <i>{r.text}</i> : r.text
        return r.ref ? (
          <a key={i} href={sefariaUrl(r.ref)} target="_blank" rel="noreferrer" title={r.ref}>
            {body}
          </a>
        ) : (
          <span key={i}>{body}</span>
        )
      })}
    </>
  )
}

/** The dictionary card: the entries for the last word clicked, Jastrow first. */
export function WordCard({
  word,
  refName,
  onClose,
}: {
  word: string
  refName: string
  onClose: () => void
}) {
  const { t } = useI18n()
  const [found, setFound] = useState<WordLookup | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setFound(null)
    setError(null)
    api<WordLookup>(`/api/words?${query({ word, ref: refName })}`)
      .then((x) => live && setFound(x))
      .catch((e: unknown) => live && setError(e instanceof ApiError ? e.message : String(e)))
    return () => {
      live = false
    }
  }, [word, refName])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <section className="word-card card" aria-label={t('dictionary')} aria-live="polite">
      <header className="word-card-head">
        <BookA size={18} aria-hidden="true" />
        <h3 dir="rtl" lang="he">
          {word}
        </h3>
        <button
          type="button"
          className="icon-btn"
          aria-label={t('close')}
          title={t('close')}
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </header>
      <div className="word-card-body">
        {error && <p className="notice notice-error">{error}</p>}
        {!found && !error && <p className="muted small">{t('lookingUp')}</p>}
        {found && found.entries.length === 0 && (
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
              <span className="muted small">{e.lexicon}</span>
              <span className="license">{e.license}</span>
            </div>
            <ol className="senses" dir="ltr" lang="en">
              {e.senses.map((s, j) => (
                <li key={j} style={{ marginInlineStart: `${s.depth * 14}px` }}>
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
                  <bdi>{x.lexicon}</bdi> <span className="license">{x.license}</span>
                </span>
              ))}
            </span>
          </p>
        )}
      </div>
    </section>
  )
}
