import {
  ChevronLeft,
  ChevronRight,
  Globe,
  Layers,
  Lightbulb,
  MessagesSquare,
  Network,
  Pencil,
  Plus,
  Sparkles,
  StickyNote,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { anatomyOf } from '../anatomy'
import { fromApi, type AnatomyResponse } from '../anatomy/generated'
import type { Anatomy } from '../anatomy/types'
import { api, ApiError, del, post, put, query } from '../api'
import { dirOf, useI18n } from '../i18n'
import type { Answer, Card, Links, Note, Shas, Sugya, WorkInfo } from '../types'
import { amudLabel } from '../ui'
import { AnatomyPanel } from './Anatomy'
import { AnswerView } from './AnswerView'
import { ConnectionsMap } from './ConnectionsMap'
import { clickedWord, WordCard, WordText } from './Dictionary'

interface Props {
  initialRef: string
  /** the step of the anatomy to open on, from the address */
  initialStep?: number
  /** the daf and step on the page changed: the address follows */
  onNavigate?: (ref: string, step: number) => void
  /** play the anatomy's sugya once it is shown */
  autoplay?: boolean
  /** learn a passage in chavruta: its ref, and its name as the learner reads it */
  onChavruta: (ref: string, label: string) => void
  /** the admin reviews and corrects written anatomies */
  isAdmin?: boolean
}

/** The section a segment ref belongs to: "Berakhot 2a:3" -> "Berakhot 2a". */
export function sectionOf(ref: string): string {
  const i = ref.indexOf(':')
  return i === -1 ? ref : ref.slice(0, i)
}

function NoteEditor({ refName, onSaved }: { refName: string; onSaved: () => void }) {
  const { t } = useI18n()
  const [body, setBody] = useState('')
  const [open, setOpen] = useState(false)
  if (!open)
    return (
      <button type="button" className="ghost" onClick={() => setOpen(true)}>
        <StickyNote size={15} aria-hidden="true" />
        {t('addNote')}
      </button>
    )
  return (
    <form
      className="note-editor"
      onSubmit={(e) => {
        e.preventDefault()
        void post<Note>('/api/notes', { ref: refName, body }).then(() => {
          setBody('')
          setOpen(false)
          onSaved()
        })
      }}
    >
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        dir="auto"
        rows={2}
        aria-label={t('addNote')}
      />
      <button type="submit" disabled={!body.trim()}>
        {t('save')}
      </button>
      <button type="button" className="btn secondary" onClick={() => setOpen(false)}>
        {t('cancel')}
      </button>
    </form>
  )
}

function CardMaker({ refName }: { refName: string }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')
  const [suggested, setSuggested] = useState<{ front: string; back: string }[]>([])
  const [message, setMessage] = useState<string | null>(null)
  if (!open)
    return (
      <button type="button" className="ghost" onClick={() => setOpen(true)}>
        <Layers size={15} aria-hidden="true" />
        {t('makeCards')}
      </button>
    )
  const add = (f: string, b: string, origin: string) =>
    post<Card>('/api/cards', { ref: refName, front: f, back: b, origin }).then(() =>
      setMessage('✓'),
    )
  return (
    <div className="card-maker">
      <input
        value={front}
        onChange={(e) => setFront(e.target.value)}
        placeholder={t('question')}
        dir="auto"
      />
      <input
        value={back}
        onChange={(e) => setBack(e.target.value)}
        placeholder={t('answer')}
        dir="auto"
      />
      <button
        type="button"
        className="btn"
        disabled={!front.trim() || !back.trim()}
        onClick={() => void add(front, back, 'manual')}
      >
        {t('addCard')}
      </button>
      <button
        type="button"
        className="btn secondary"
        onClick={() =>
          void post<{ front: string; back: string }[]>('/api/cards/suggest', { unit: refName })
            .then(setSuggested)
            .catch((e: unknown) => setMessage(e instanceof ApiError ? e.message : String(e)))
        }
      >
        {t('suggestCards')}
      </button>
      {suggested.map((s) => (
        <div key={s.front} className="suggested" dir="auto">
          <strong>{s.front}</strong> — {s.back}{' '}
          <button
            type="button"
            className="icon-btn"
            aria-label={t('addCard')}
            onClick={() => void add(s.front, s.back, 'suggested')}
          >
            <Plus size={15} />
          </button>
        </div>
      ))}
      {message && <span className="muted">{message}</span>}
    </div>
  )
}

export function SugyaView({
  initialRef,
  initialStep = 0,
  onNavigate,
  autoplay = false,
  onChavruta,
  isAdmin = false,
}: Props) {
  const { t, lang } = useI18n()
  const [works, setWorks] = useState<WorkInfo[]>([])
  const [shas, setShas] = useState<Shas | null>(null)
  const [ref, setRefState] = useState(sectionOf(initialRef))
  // the step to open on once the daf is read: from the address, else the first
  const pendingStep = useRef<number | null>(initialStep)
  // what the address was last told, to tell Back and Forward apart from this page's own changes
  const reported = useRef({ ref: sectionOf(initialRef), step: initialStep })
  const setRef = (r: string) => {
    pendingStep.current = 0
    setStep(0)
    setRefState(r)
  }
  const [sugya, setSugya] = useState<Sugya | null>(null)
  const [loading, setLoading] = useState(false)
  const [links, setLinks] = useState<Links | null>(null)
  const [lookup, setLookup] = useState<{ word: string; ref: string } | null>(null)
  const [explained, setExplained] = useState<
    Record<string, { answer: Answer | null; error: string | null }>
  >({})
  const [error, setError] = useState<string | null>(null)
  const [show, setShow] = useState({ translation: true, Rashi: true, Tosafot: false })
  const [anatomyOn, setAnatomyOn] = useState(true)
  const [step, setStep] = useState(initialStep)
  const [written, setWritten] = useState<Anatomy | null>(null)
  const [writing, setWriting] = useState(false)
  const [anatomyError, setAnatomyError] = useState<string | null>(null)

  useEffect(() => {
    void api<WorkInfo[]>('/api/works')
      .then(setWorks)
      .catch(() => undefined)
    void api<Shas>('/api/shas')
      .then(setShas)
      .catch(() => undefined)
  }, [])

  const load = (r: string) => {
    setLoading(true)
    return api<Sugya>(`/api/sugya?${query({ ref: r })}`)
      .then((s) => {
        setSugya(s)
        setError(null)
        if (s.ref !== r) setRef(s.ref) // a whole daf ("Arakhin 14") opens on its first amud
      })
      .catch((e: unknown) => setError(e instanceof ApiError ? e.message : String(e)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    setLinks(null)
    setLookup(null)
    setExplained({})
    void load(ref)
    void api<Links>(`/api/links?${query({ ref })}`)
      .then(setLinks)
      .catch(() => setLinks(null))
  }, [ref])

  const closeLookup = useCallback(() => setLookup(null), [])
  /** asks for an explanation of one line, with its Rashi and Tosafot, shown under the line */
  const explain = (segRef: string, label: string) => {
    if (explained[segRef]) {
      setExplained((x) => {
        const rest = { ...x }
        delete rest[segRef]
        return rest
      })
      return
    }
    setExplained((x) => ({ ...x, [segRef]: { answer: null, error: null } }))
    post<Answer>('/api/ask', {
      question: `${t('explainQuestion')} ${label}`,
      mode: 'explain',
      anchor_ref: segRef,
    })
      .then((answer) => setExplained((x) => ({ ...x, [segRef]: { answer, error: null } })))
      .catch((e: unknown) =>
        setExplained((x) => ({
          ...x,
          [segRef]: { answer: null, error: e instanceof ApiError ? e.message : String(e) },
        })),
      )
  }
  const work = works.find((w) => w.title === sugya?.work)
  const tractate = shas?.tractates.find(
    (x) => ref.startsWith(`${x.title} `) && x.amudim.includes(ref.slice(x.title.length + 1)),
  )
  // the daf on the page, which lags behind the menus while the next one is read
  const shown = shas?.tractates.find((x) => sugya?.ref.startsWith(`${x.title} `))
  const fromSefaria = sugya?.source === 'sefaria'
  const english = sugya?.segments.some((s) => s.texts.some((x) => x.language === 'en')) ?? false
  const handMade = anatomyOf(sugya?.ref)
  const anatomy = handMade ?? (written?.ref === sugya?.ref ? written : null) ?? undefined
  // a step from the address may be past the end of the anatomy
  const at = anatomy ? Math.max(0, Math.min(step, anatomy.steps.length - 1)) : 0
  const marked = anatomy && anatomyOn ? anatomy.steps[at] : undefined
  const tractateHe =
    shown && sugya
      ? `${shown.he_title} ${amudLabel(sugya.ref.slice(shown.title.length + 1), 'he')}`
      : null
  /** a segment as a learner names it: "ברכות ל״ז ע״ב, שורה 5" */
  const segLabel = (segRef: string) => {
    const line = segRef.split(':').slice(-1)[0]
    return lang === 'he' && tractateHe ? `${tractateHe}, ${t('line')} ${line}` : segRef
  }

  // Back or Forward (or a link) changed the address: follow it.
  useEffect(() => {
    const r = sectionOf(initialRef)
    if (r === reported.current.ref && initialStep === reported.current.step) return
    reported.current = { ref: r, step: initialStep }
    pendingStep.current = initialStep
    setStep(initialStep)
    if (r !== ref) setRefState(r)
  }, [initialRef, initialStep])

  // The address follows the daf and the step on the page, once the daf is read.
  useEffect(() => {
    if (!sugya || sugya.ref !== ref) return
    const now = { ref: sugya.ref, step: anatomy ? at : 0 }
    if (now.ref === reported.current.ref && now.step === reported.current.step) return
    reported.current = now
    onNavigate?.(now.ref, now.step)
  }, [sugya?.ref, ref, at, !!anatomy])
  const canWrite = !!sugya && !handMade && !!shas && !!tractate && sugya.ref === ref

  useEffect(() => {
    if (!sugya) return
    setStep(pendingStep.current ?? 0)
    pendingStep.current = null
    setAnatomyError(null)
    if (anatomyOf(sugya.ref)) return
    readWritten(sugya.ref)
  }, [sugya?.ref])

  /** an anatomy written earlier for this amud, by anyone, as it stands after any review */
  const readWritten = (r: string) =>
    void api<AnatomyResponse>(`/api/anatomy?${query({ ref: r })}`)
      .then((x) => setWritten(fromApi(x)))
      .catch(() => setWritten(null))

  const writeAnatomy = () => {
    if (!sugya) return
    setWriting(true)
    setAnatomyError(null)
    void post<AnatomyResponse>('/api/anatomy', { ref: sugya.ref })
      .then((r) => {
        setWritten(fromApi(r))
        setAnatomyOn(true)
      })
      .catch((e: unknown) => setAnatomyError(e instanceof ApiError ? e.message : String(e)))
      .finally(() => setWriting(false))
  }

  return (
    <div className="sugya">
      <div className="sugya-nav">
        <select
          value={tractate ? `t:${tractate.title}` : `w:${sugya?.work ?? ''}`}
          onChange={(e) => {
            const [kind, title] = [e.target.value.slice(0, 2), e.target.value.slice(2)]
            if (kind === 't:') {
              const x = shas?.tractates.find((y) => y.title === title)
              if (x?.amudim[0]) setRef(`${x.title} ${x.amudim[0]}`)
            } else {
              const w = works.find((y) => y.title === title)
              if (w?.sections[0]) setRef(w.sections[0])
            }
          }}
          aria-label={t('works')}
        >
          <optgroup label={t('library')}>
            {works
              .filter((w) => !shas?.tractates.some((x) => x.title === w.title))
              .map((w) => (
                <option key={w.title} value={`w:${w.title}`}>
                  {lang === 'he' ? w.he_title : w.title}
                </option>
              ))}
          </optgroup>
          {shas && (
            <optgroup label={t('talmud')}>
              {shas.tractates.map((x) => (
                <option key={x.title} value={`t:${x.title}`}>
                  {lang === 'he' ? x.he_title : x.title}
                  {shas.library.includes(x.title) ? ` · ${t('inLibrary')}` : ''}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <select value={ref} onChange={(e) => setRef(e.target.value)} aria-label={t('learn')}>
          {tractate
            ? tractate.amudim.map((a) => (
                <option key={a} value={`${tractate.title} ${a}`}>
                  {amudLabel(a, lang)}
                </option>
              ))
            : (work?.sections ?? [ref]).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
        </select>
        <span className="stepper">
          <button
            type="button"
            className="icon-btn bordered"
            disabled={!sugya?.previous}
            aria-label={t('previous')}
            title={t('previous')}
            onClick={() => sugya?.previous && setRef(sugya.previous)}
          >
            <ChevronLeft size={18} className="flip-rtl" />
          </button>
          <button
            type="button"
            className="icon-btn bordered"
            disabled={!sugya?.next}
            aria-label={t('next')}
            title={t('next')}
            onClick={() => sugya?.next && setRef(sugya.next)}
          >
            <ChevronRight size={18} className="flip-rtl" />
          </button>
        </span>
        <span className="toggles">
          <label className="chip">
            <input
              type="checkbox"
              checked={show.translation}
              onChange={(e) => setShow({ ...show, translation: e.target.checked })}
            />
            {t('translation')}
          </label>
          <label className="chip">
            <input
              type="checkbox"
              checked={show.Rashi}
              onChange={(e) => setShow({ ...show, Rashi: e.target.checked })}
            />
            <span className="swatch" style={{ background: 'var(--rashi)' }} />
            רש״י
          </label>
          <label className="chip">
            <input
              type="checkbox"
              checked={show.Tosafot}
              onChange={(e) => setShow({ ...show, Tosafot: e.target.checked })}
            />
            <span className="swatch" style={{ background: 'var(--tosafot)' }} />
            תוספות
          </label>
          {anatomy ? (
            <button
              type="button"
              className="chip an-chip"
              aria-pressed={anatomyOn}
              title={t('anatomyTitle')}
              onClick={() => setAnatomyOn(!anatomyOn)}
            >
              <Sparkles size={14} aria-hidden="true" />
              {t('anatomy')}
            </button>
          ) : (
            canWrite && (
              <button
                type="button"
                className="chip an-chip"
                title={t('makeAnatomyTitle')}
                disabled={writing}
                onClick={writeAnatomy}
              >
                <Sparkles size={14} aria-hidden="true" />
                {t('makeAnatomy')}
              </button>
            )
          )}
        </span>
      </div>
      {canWrite && !anatomy && !writing && (
        <p className="muted small an-offer">
          <Sparkles size={14} aria-hidden="true" />
          {t('makeAnatomyExplain')}
        </p>
      )}
      {error && <div className="notice notice-error">{error}</div>}
      {writing && (
        <p className="muted small an-writing" role="status">
          <Sparkles size={14} aria-hidden="true" />
          {t('makingAnatomy')}
        </p>
      )}
      {anatomyError && <div className="notice notice-error">{anatomyError}</div>}
      {loading && tractate && !shas?.library.includes(tractate.title) && (
        <p className="muted small" role="status">
          {t('readingDaf')}
        </p>
      )}
      {sugya && anatomy && anatomyOn && (
        <AnatomyPanel
          key={anatomy.ref}
          anatomy={anatomy}
          sugya={sugya}
          step={at}
          onStep={setStep}
          autoplay={autoplay && sugya.ref === sectionOf(initialRef)}
          onShowInDaf={(r) => {
            document.getElementById(r)?.scrollIntoView?.({ block: 'center' })
          }}
          review={{ isAdmin, onChanged: () => readWritten(anatomy.ref) }}
        />
      )}
      {sugya && (
        <div className="sugya-body">
          <div className="segments">
            <div className="sugya-title">
              <h2>
                <bdi>{lang === 'he' && tractateHe ? tractateHe : sugya.ref}</bdi>
              </h2>
              {shown ? (
                <span className="eyebrow">
                  <bdi>{lang === 'he' ? sugya.ref : shown.title}</bdi>
                </span>
              ) : (
                work && (
                  <span className="eyebrow">{lang === 'he' ? work.he_title : work.title}</span>
                )
              )}
              {fromSefaria && (
                <span className="source-fetched" title={t('fromSefariaDaf')}>
                  <Globe size={12} aria-hidden="true" />
                  {t('fetched')}
                </span>
              )}
            </div>
            {fromSefaria && <p className="muted small daf-source">{t('fromSefariaDaf')}</p>}
            <p className="muted small word-hint">{t('wordHint')}</p>
            {fromSefaria && show.translation && !english && (
              <p className="muted small daf-source">{t('noTranslation')}</p>
            )}
            {sugya.segments.map((seg) => {
              const he = seg.texts.find((x) => x.language === 'he')
              const en = seg.texts.find((x) => x.language === 'en')
              const notes = sugya.notes.filter((n) => n.ref === seg.ref)
              const commentary = seg.commentary.filter(
                (c) =>
                  ((c.work.startsWith('Rashi') && show.Rashi) ||
                    (c.work.startsWith('Tosafot') && show.Tosafot)) &&
                  (c.language === 'he' || show.translation),
              )
              return (
                <article key={seg.ref} className="segment" id={seg.ref}>
                  <div className="segment-ref">
                    <bdi>{seg.ref.split(':').slice(-1)[0]}</bdi>
                  </div>
                  <div className="segment-texts">
                    {he && (
                      <p
                        dir="rtl"
                        className="hebrew words"
                        onClick={(e) => {
                          const w = clickedWord(e)
                          if (w) setLookup({ word: w, ref: seg.ref })
                        }}
                      >
                        <WordText
                          text={he.text}
                          mark={
                            marked && seg.ref === `${sugya.ref}:${marked.line}`
                              ? marked.mark
                              : undefined
                          }
                          markClass="an-mark"
                        />
                      </p>
                    )}
                    {en && show.translation && <p dir="ltr">{en.text}</p>}
                    {commentary.map((c) => (
                      <p
                        key={c.ref + c.language}
                        className={
                          (c.work.startsWith('Tosafot') ? 'commentary tosafot' : 'commentary') +
                          (c.language === 'he' ? ' words' : '')
                        }
                        dir={dirOf(c.language)}
                        onClick={(e) => {
                          const w = c.language === 'he' ? clickedWord(e) : null
                          if (w) setLookup({ word: w, ref: c.ref })
                        }}
                      >
                        <span className="commentary-tag">
                          {c.work.startsWith('Rashi') ? 'רש״י' : 'תוס׳'}
                        </span>
                        {c.language === 'he' ? <WordText text={c.text} /> : c.text}
                      </p>
                    ))}
                    {notes.map((n) => (
                      <div key={n.id} className="note" dir="auto">
                        <StickyNote size={16} aria-hidden="true" />
                        <span className="note-body">{n.body}</span>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={t('delete')}
                          title={t('delete')}
                          onClick={() => void del(`/api/notes/${n.id}`).then(() => load(ref))}
                        >
                          <Trash2 size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={t('edit')}
                          title={t('edit')}
                          onClick={() => {
                            const body = window.prompt(t('edit'), n.body)
                            if (body)
                              void put(`/api/notes/${n.id}`, { ref: n.ref, body }).then(() =>
                                load(ref),
                              )
                          }}
                        >
                          <Pencil size={15} />
                        </button>
                      </div>
                    ))}
                    {explained[seg.ref] && (
                      <div className="explained" aria-live="polite">
                        {explained[seg.ref]!.error && (
                          <p className="notice notice-error">{explained[seg.ref]!.error}</p>
                        )}
                        {!explained[seg.ref]!.answer && !explained[seg.ref]!.error && (
                          <p className="muted small">{t('explaining')}</p>
                        )}
                        {explained[seg.ref]!.answer && (
                          <AnswerView answer={explained[seg.ref]!.answer!} />
                        )}
                      </div>
                    )}
                    <div className="segment-actions">
                      <button
                        type="button"
                        className="ghost"
                        aria-expanded={!!explained[seg.ref]}
                        onClick={() => explain(seg.ref, segLabel(seg.ref))}
                      >
                        <Lightbulb size={15} aria-hidden="true" />
                        {t('explainLine')}
                      </button>
                      <NoteEditor refName={seg.ref} onSaved={() => void load(ref)} />
                      <CardMaker refName={seg.ref} />
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => onChavruta(seg.ref, segLabel(seg.ref))}
                      >
                        <MessagesSquare size={15} aria-hidden="true" />
                        {t('learnThis')}
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
            <p className="attribution">
              {sugya.attribution.map((a) => (
                <span key={a.language + a.version}>
                  <bdi>{a.version}</bdi> <span className="license">{a.license}</span>
                </span>
              ))}
              {sugya.skipped && sugya.skipped.length > 0 && (
                <span className="not-shown">
                  {t('notShown')}{' '}
                  {sugya.skipped.map((x) => (
                    <span key={x.version}>
                      <bdi>{x.version}</bdi> <span className="license">{x.license}</span>
                    </span>
                  ))}
                </span>
              )}
            </p>
          </div>
          {lookup && <WordCard word={lookup.word} refName={lookup.ref} onClose={closeLookup} />}
          <aside className="side card">
            <h3>
              <Network size={18} aria-hidden="true" />
              {t('connections')}
            </h3>
            {links ? (
              <ConnectionsMap links={links} onOpen={(r) => setRef(sectionOf(r))} />
            ) : (
              <p className="muted">…</p>
            )}
          </aside>
        </div>
      )}
    </div>
  )
}
