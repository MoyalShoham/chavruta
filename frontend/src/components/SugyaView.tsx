import {
  ChevronLeft,
  ChevronRight,
  Globe,
  Layers,
  MessagesSquare,
  Network,
  Plus,
  Sparkles,
  StickyNote,
} from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { anatomyOf } from '../anatomy'
import { fromApi, type AnatomyResponse } from '../anatomy/generated'
import type { Anatomy } from '../anatomy/types'
import { Personal, useAccount, useForget } from '../account'
import { api, ApiError, newRequestId, post, query } from '../api'
import { useArrival, type Arrival } from '../arrive'
import { useAttempt } from '../errors'
import { dirOf, useI18n } from '../i18n'
import { add, change, merge, type Kept } from '../notes'
import { placeLabel, sectionOf } from '../places'
import { remember, remembered } from '../remember'
import type { Card, Links, Note, Shas, Sugya, WorkInfo } from '../types'
import { amudLabel } from '../ui'
import { AnatomyPanel, STEP_NOW } from './Anatomy'
import { ConnectionsMap } from './ConnectionsMap'
import { DisplayMenu } from './DisplayMenu'
import { WORD_HELP, WordCard, WordHint, WordText, type OpenWord } from './Dictionary'
import { ErrorNotice } from './ErrorNotice'
import { useNeedsAccount, type Stops } from './Guest'
import { JumpTo } from './JumpTo'
import { LineActions } from './LineActions'
import { NoteItem } from './Notes'
import { Place } from './Place'
import { ModelNotice } from './Plan'
import { StepCard } from './StepCard'

export { sectionOf }

interface Props {
  initialRef: string
  /** the step of the anatomy to open on, from the address */
  initialStep?: number
  /** the daf and step on the page changed: the address follows */
  onNavigate?: (ref: string, step: number) => void
  /** play the anatomy's sugya once it is shown */
  autoplay?: boolean
  /** the line or step the daf was opened for */
  arriving?: Arrival | null
  /** learn a passage in chavruta: its ref, and its name as the learner reads it */
  onChavruta: (ref: string, label: string) => void
  /** the admin reviews and corrects written anatomies */
  isAdmin?: boolean
}

function NoteEditor({
  refName,
  stops,
  onSaved,
}: {
  refName: string
  stops: Stops
  onSaved: (note: Note) => void
}) {
  const { t } = useI18n()
  const [body, setBody] = useState('')
  const [open, setOpen] = useState(false)
  const { failed, attempt } = useAttempt()
  // one tap opens the box ready to write in, and closing it gives the button back
  const opener = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const wasOpen = useRef(false)
  useLayoutEffect(() => {
    if (open) box.current?.focus()
    else if (wasOpen.current) opener.current?.focus({ preventScroll: true })
    wasOpen.current = open
  }, [open])
  // the same words sent again, because no answer came, are the same note and not a second one
  const sent = useRef<{ body: string; id: string } | null>(null)
  const forgotten = useRef(0)
  useForget(() => {
    forgotten.current += 1
    sent.current = null
    setOpen(false)
    setBody('')
  })
  if (!open)
    return (
      <button
        ref={opener}
        type="button"
        className="ghost"
        onClick={(e) => stops('note', e.currentTarget) || setOpen(true)}
      >
        <StickyNote size={15} aria-hidden="true" />
        {t('addNote')}
      </button>
    )
  const save = () => {
    if (sent.current?.body !== body) sent.current = { body, id: newRequestId() }
    const { id } = sent.current
    const by = forgotten.current
    attempt(() =>
      post<Note>('/api/notes', { ref: refName, body, request_id: id }).then((note) => {
        if (forgotten.current !== by) return // whoever wrote it has left, and someone else may be here
        sent.current = null
        setBody('')
        setOpen(false)
        onSaved(note)
      }),
    )
  }
  return (
    <Personal>
      <form
        className="note-editor"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <textarea
          ref={box}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          dir="auto"
          rows={2}
          maxLength={10_000}
          aria-label={t('addNote')}
        />
        <button type="submit" disabled={!body.trim()}>
          {t('save')}
        </button>
        <button type="button" className="btn secondary" onClick={() => setOpen(false)}>
          {t('cancel')}
        </button>
        {failed && <ErrorNotice error={failed.error} onRetry={save} />}
      </form>
    </Personal>
  )
}

function CardMaker({ refName, stops }: { refName: string; stops: Stops }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')
  const [suggested, setSuggested] = useState<{ front: string; back: string }[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const { failed, attempt } = useAttempt()
  const { user, refresh } = useAccount()
  useForget(() => {
    setOpen(false)
    setFront('')
    setBack('')
    setSuggested([])
    setMessage(null)
  })
  if (!open)
    return (
      <button
        type="button"
        className="ghost"
        onClick={(e) => stops('cards', e.currentTarget) || setOpen(true)}
      >
        <Layers size={15} aria-hidden="true" />
        {t('makeCards')}
      </button>
    )
  const add = (f: string, b: string, origin: string) => {
    setMessage(null)
    attempt(() =>
      post<Card>('/api/cards', { ref: refName, front: f, back: b, origin }).then(() =>
        setMessage('✓'),
      ),
    )
  }
  return (
    <Personal>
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
          onClick={() => add(front, back, 'manual')}
        >
          {t('addCard')}
        </button>
        <button
          type="button"
          className="btn secondary"
          onClick={() =>
            attempt(() =>
              post<{ front: string; back: string }[]>('/api/cards/suggest', { unit: refName })
                .then(setSuggested)
                .then(refresh),
            )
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
              onClick={() => add(s.front, s.back, 'suggested')}
            >
              <Plus size={15} />
            </button>
          </div>
        ))}
        {user?.usage && <p className="muted small">{t('suggestCost')}</p>}
        {message && <span className="muted">{message}</span>}
        {failed && <ModelNotice error={failed.error} onRetry={failed.again} />}
      </div>
    </Personal>
  )
}

const DAF_TOP = 'daf-top'

export function SugyaView({
  initialRef,
  initialStep = 0,
  onNavigate,
  autoplay = false,
  arriving = null,
  onChavruta,
  isAdmin = false,
}: Props) {
  const { t, lang } = useI18n()
  const { guest, session } = useAccount()
  const { stops, prompt, clear } = useNeedsAccount()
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
  const [arrival, setArrival] = useState<Arrival | null>(arriving)
  useEffect(() => setArrival(arriving), [arriving])
  /** the learner chose another daf: it opens at its beginning, wherever they were in the last one */
  const go = (r: string, quiet = true) => {
    setRef(r)
    setArrival({ at: 'daf', quiet })
  }
  const [sugya, setSugya] = useState<Sugya | null>(null)
  // of the daf on the page, with those that were deleted here
  const [notes, setNotes] = useState<Kept[]>([])
  const [loading, setLoading] = useState(false)
  const [links, setLinks] = useState<Links | null>(null)
  const [linksFailed, setLinksFailed] = useState(false)
  const [lookup, setLookup] = useState<OpenWord | null>(null)
  const [wordHint, setWordHint] = useState(() => !remembered('chavruta-word-opened'))
  const [error, setError] = useState<unknown>(null)
  const [show, setShow] = useState({ translation: true, Rashi: true, Tosafot: false })
  const [anatomyOn, setAnatomyOn] = useState(true)
  const [step, setStep] = useState(initialStep)
  const [written, setWritten] = useState<Anatomy | null>(null)
  const [writing, setWriting] = useState(false)
  const [anatomyError, setAnatomyError] = useState<unknown>(null)

  useEffect(() => {
    void api<WorkInfo[]>('/api/works')
      .then(setWorks)
      .catch(() => undefined)
    void api<Shas>('/api/shas')
      .then(setShas)
      .catch(() => undefined)
  }, [])

  // an answer about a daf that was left, or for someone who signed out, comes too late to be shown
  const reading = useRef(0)
  const linking = useRef(0)
  const load = (r: string) => {
    const mine = ++reading.current
    const here = () => mine === reading.current
    setLoading(true)
    return api<Sugya>(`/api/sugya?${query({ ref: r })}`)
      .then((s) => {
        if (!here()) return
        setSugya(s)
        setNotes((all) =>
          merge(
            all.filter((k) => sectionOf(k.note.ref) === s.ref),
            s.notes,
            mine,
          ),
        )
        setError(null)
        if (s.ref !== r) setRef(s.ref) // a whole daf ("Arakhin 14") opens on its first amud
      })
      .catch((e: unknown) => {
        if (here()) setError(e)
      })
      .finally(() => {
        if (here()) setLoading(false)
      })
  }

  const loadLinks = () => {
    const mine = ++linking.current
    setLinks(null)
    setLinksFailed(false)
    void api<Links>(`/api/links?${query({ ref })}`)
      .then((x) => mine === linking.current && setLinks(x))
      .catch(() => mine === linking.current && setLinksFailed(true))
  }

  useEffect(() => {
    setLookup(null)
    setWordHint(!remembered('chavruta-word-opened'))
    void load(ref)
    loadLinks()
  }, [ref])

  const openWord = useCallback((w: OpenWord) => {
    setLookup(w)
    remember('chavruta-word-opened') // the hint stays until the next daf, so the lines do not jump
  }, [])
  const closeLookup = useCallback(() => setLookup(null), [])

  // Someone signed in or out over the open daf. Their notes, the lines they had explained and what an
  // account is told of an anatomy leave the screen with them, and are read again for whoever is here.
  useForget(() => {
    setSugya((s) => s && { ...s, notes: [], explained: {}, saved_steps: [] })
    setNotes([])
    setWritten((w) =>
      w?.review ? { ...w, review: { ...w.review, reviewedBy: null, reports: [] } } : w,
    )
    setAnatomyError(null)
  })
  const readIn = useRef(session)
  useEffect(() => {
    if (readIn.current === session) return
    readIn.current = session
    void load(ref)
    if (linksFailed) loadLinks()
    if (sugya && !anatomyOf(sugya.ref)) readWritten(sugya.ref)
  }, [session])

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
  useArrival(
    arrival,
    arrival?.at === 'step' ? STEP_NOW : (arrival?.line ?? DAF_TOP),
    DAF_TOP,
    sugya?.ref === ref ? `${ref} ${!!anatomy}` : null,
  )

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

  // what a guest was told of one amud is never on the screen with the next
  useLayoutEffect(clear, [sugya?.ref])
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
      .catch((e: unknown) => {
        // no longer there; on any other failure the one on the page stays
        if (e instanceof ApiError && e.status === 404) setWritten(null)
      })

  const writeAnatomy = () => {
    if (!sugya) return
    setWriting(true)
    setAnatomyError(null)
    void post<AnatomyResponse>('/api/anatomy', { ref: sugya.ref })
      .then((r) => {
        setWritten(fromApi(r))
        setAnatomyOn(true)
      })
      .catch(setAnatomyError)
      .finally(() => setWriting(false))
  }

  return (
    <div
      className="sugya"
      id={DAF_TOP}
      tabIndex={-1}
      role="group"
      aria-label={sugya ? placeLabel(sugya.ref, lang) : undefined}
    >
      <div className="sugya-nav">
        <JumpTo shas={shas} here={tractate?.title} onGo={(r) => go(r, false)} />
        <span className="stepper">
          <button
            type="button"
            className="icon-btn bordered"
            disabled={!sugya?.previous}
            aria-label={t(tractate ? 'previousAmud' : 'previous')}
            title={t(tractate ? 'previousAmud' : 'previous')}
            onClick={() => sugya?.previous && go(sugya.previous)}
          >
            <ChevronLeft size={18} className="flip-rtl" />
          </button>
          <button
            type="button"
            className="icon-btn bordered"
            disabled={!sugya?.next}
            aria-label={t(tractate ? 'nextAmud' : 'next')}
            title={t(tractate ? 'nextAmud' : 'next')}
            onClick={() => sugya?.next && go(sugya.next)}
          >
            <ChevronRight size={18} className="flip-rtl" />
          </button>
        </span>
        <DisplayMenu />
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
                onClick={(e) => stops('anatomy', e.currentTarget) || writeAnatomy()}
              >
                <Sparkles size={14} aria-hidden="true" />
                {t('makeAnatomy')}
              </button>
            )
          )}
        </span>
      </div>
      <div className="by-list">
        <span className="muted small">{t('byList')}</span>
        <select
          value={tractate ? `t:${tractate.title}` : `w:${sugya?.work ?? ''}`}
          onChange={(e) => {
            const [kind, title] = [e.target.value.slice(0, 2), e.target.value.slice(2)]
            if (kind === 't:') {
              const x = shas?.tractates.find((y) => y.title === title)
              if (x?.amudim[0]) go(`${x.title} ${x.amudim[0]}`)
            } else {
              const w = works.find((y) => y.title === title)
              if (w?.sections[0]) go(w.sections[0])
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
        <select value={ref} onChange={(e) => go(e.target.value)} aria-label={t('learn')}>
          {tractate
            ? tractate.amudim.map((a) => (
                <option key={a} value={`${tractate.title} ${a}`}>
                  {amudLabel(a, lang)}
                </option>
              ))
            : (work?.sections ?? [ref]).map((s) => (
                <option key={s} value={s}>
                  {placeLabel(s, lang)}
                </option>
              ))}
        </select>
      </div>
      {canWrite && !anatomy && !writing && (
        <p className="muted small an-offer">
          <Sparkles size={14} aria-hidden="true" />
          {t('makeAnatomyExplain')}
        </p>
      )}
      {error !== null && (
        <ErrorNotice
          error={error}
          onRetry={() => {
            void load(ref)
            loadLinks()
          }}
        />
      )}
      {writing && (
        <p className="muted small an-writing" role="status">
          <Sparkles size={14} aria-hidden="true" />
          {t('makingAnatomy')}
        </p>
      )}
      {anatomyError !== null && (
        <ModelNotice error={anatomyError} onRetry={writeAnatomy} reason="anatomy" />
      )}
      {prompt}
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
          stepCard={(i, onUse) => {
            const step = anatomy.steps[i]
            return (
              step && (
                <StepCard
                  key={`card-${i}`}
                  anatomy={anatomy}
                  index={i}
                  step={step}
                  saved={sugya.saved_steps ?? []}
                  onChange={(now) => setSugya((s) => s && { ...s, saved_steps: now })}
                  onStale={() => void load(ref)}
                  onUse={onUse}
                />
              )
            )
          }}
          review={{ isAdmin, onChanged: () => readWritten(anatomy.ref) }}
        />
      )}
      {sugya && (
        <div className="sugya-body">
          <div className="segments">
            <div className="sugya-title">
              <h2>
                <Place of={sugya.ref} />
              </h2>
              {lang === 'en' && (shown ?? work) && (
                <span className="eyebrow">{(shown ?? work)?.title}</span>
              )}
              {fromSefaria && (
                <span className="source-fetched" title={t('fromSefariaDaf')}>
                  <Globe size={12} aria-hidden="true" />
                  {t('fetched')}
                </span>
              )}
            </div>
            {fromSefaria && <p className="muted small daf-source">{t('fromSefariaDaf')}</p>}
            {fromSefaria && show.translation && !english && (
              <p className="muted small daf-source">{t('noTranslation')}</p>
            )}
            {wordHint && <WordHint />}
            <p id={WORD_HELP} className="sr-only">
              {t('wordHelp')}
            </p>
            {sugya.segments.map((seg) => {
              const he = seg.texts.find((x) => x.language === 'he')
              const en = seg.texts.find((x) => x.language === 'en')
              const written = guest ? [] : notes.filter((k) => k.note.ref === seg.ref)
              const commentary = seg.commentary.filter(
                (c) =>
                  ((c.work.startsWith('Rashi') && show.Rashi) ||
                    (c.work.startsWith('Tosafot') && show.Tosafot)) &&
                  (c.language === 'he' || show.translation),
              )
              return (
                <article
                  key={seg.ref}
                  className={arrival?.line === seg.ref ? 'segment came' : 'segment'}
                  id={seg.ref}
                  tabIndex={-1}
                >
                  <div className="segment-ref">
                    <bdi>{seg.ref.split(':').slice(-1)[0]}</bdi>
                  </div>
                  <div className="segment-texts">
                    {he && (
                      <p dir="rtl" className="hebrew">
                        <WordText
                          text={he.text}
                          refName={seg.ref}
                          openAt={lookup?.ref === seg.ref ? lookup.n : undefined}
                          onOpen={openWord}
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
                          c.work.startsWith('Tosafot') ? 'commentary tosafot' : 'commentary'
                        }
                        dir={dirOf(c.language)}
                      >
                        <span className="commentary-tag">
                          {c.work.startsWith('Rashi') ? 'רש״י' : 'תוס׳'}
                        </span>
                        {c.language === 'he' ? (
                          <WordText
                            text={c.text}
                            refName={c.ref}
                            openAt={lookup?.ref === c.ref ? lookup.n : undefined}
                            onOpen={openWord}
                          />
                        ) : (
                          c.text
                        )}
                      </p>
                    ))}
                    <Personal>
                      {written.map((k) => (
                        <NoteItem
                          key={k.key}
                          kept={k}
                          onChange={(now) => {
                            const at = reading.current
                            setNotes((all) => change(all, k.key, { ...now, at }))
                          }}
                        />
                      ))}
                    </Personal>
                    <LineActions
                      refName={seg.ref}
                      label={placeLabel(seg.ref, lang)}
                      gemara={!!shown}
                      saved={guest ? undefined : sugya.explained?.[seg.ref]}
                    >
                      {(stopped) => (
                        <>
                          <NoteEditor
                            refName={seg.ref}
                            stops={stopped}
                            onSaved={(note) => {
                              const at = reading.current
                              setNotes((all) => add(all, note, at))
                            }}
                          />
                          <CardMaker refName={seg.ref} stops={stopped} />
                          <button
                            type="button"
                            className="ghost"
                            onClick={(e) =>
                              stopped('chavruta', e.currentTarget) ||
                              onChavruta(seg.ref, placeLabel(seg.ref, lang))
                            }
                          >
                            <MessagesSquare size={15} aria-hidden="true" />
                            {t('learnThis')}
                          </button>
                        </>
                      )}
                    </LineActions>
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
          {lookup && <WordCard open={lookup} onClose={closeLookup} />}
          <aside className="side card">
            <h3>
              <Network size={18} aria-hidden="true" />
              {t('connections')}
            </h3>
            {links ? (
              <ConnectionsMap links={links} onOpen={(r) => go(sectionOf(r), false)} />
            ) : linksFailed ? (
              <p className="muted small" role="status">
                {t('linksFailed')}{' '}
                <button type="button" className="link" onClick={loadLinks}>
                  {t('tryAgain')}
                </button>
              </p>
            ) : (
              <p className="muted">…</p>
            )}
          </aside>
        </div>
      )}
    </div>
  )
}
