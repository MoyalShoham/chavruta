import { CircleHelp, Cog, MousePointerClick, Sparkles, X } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { useI18n } from '../i18n'
import { along, ease, P, pts, readMats, type Mats, type Vec3 } from '../anatomy/iso'
import type { Anatomy, Figure, FigureState, Step } from '../anatomy/types'
import type { Sugya } from '../types'

/** A flag kept in the browser, for hints a learner has already seen. */
function remembered(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}
function remember(key: string) {
  try {
    localStorage.setItem(key, '1')
  } catch {
    /* storage unavailable */
  }
}

const reducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** `text` with the first occurrence of `mark` wrapped in <mark>; the text alone if it is not there. */
export function Marked({
  text,
  mark,
  className,
}: {
  text: string
  mark: string
  className?: string
}) {
  const at = mark ? text.indexOf(mark) : -1
  if (at < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, at)}
      <mark className={className}>{mark}</mark>
      {text.slice(at + mark.length)}
    </>
  )
}

interface Live {
  state: FigureState
  mats: Mats | null
  station: string
  swap: { from: string; to: string; p: number; t0: number } | null
  collected: Record<'a' | 'b', number>
  route: Vec3[]
  cycle: number | null
  dropped: boolean
  fitted: boolean
}

/** The machine: an isometric SVG drawn by the figure, its controls, and a live readout. */
export function Machine({
  figure,
  state,
  onChange,
  hint,
}: {
  figure: Figure
  state: FigureState
  onChange: (s: FigureState) => void
  /** shown over the controls until the learner first uses them */
  hint?: ReactNode
}) {
  const svgRef = useRef<SVGSVGElement>(null)
  const defsRef = useRef<SVGDefsElement>(null)
  const sceneRef = useRef<SVGGElement>(null)
  const routeRef = useRef<SVGGElement>(null)
  const tokenRef = useRef<SVGGElement>(null)
  const labelsRef = useRef<SVGGElement>(null)
  const reduce = useMemo(reducedMotion, [])
  const live = useRef<Live>({
    state,
    mats: null,
    station: figure.station(state),
    swap: null,
    collected: { a: 0, b: 0 },
    route: [],
    cycle: null,
    dropped: false,
    fitted: false,
  })

  const fit = useCallback(() => {
    const svg = svgRef.current
    try {
      const b = sceneRef.current?.getBBox()
      const l = labelsRef.current?.getBBox()
      if (!svg || !b || !l || b.width < 50) return
      const x0 = Math.min(b.x, l.x) - 14
      const y0 = Math.min(b.y, l.y) - 14
      const x1 = Math.max(b.x + b.width, l.x + l.width) + 14
      const y1 = Math.max(b.y + b.height, l.y + l.height) + 14
      svg.setAttribute(
        'viewBox',
        `${Math.round(x0)} ${Math.round(y0)} ${Math.round(x1 - x0)} ${Math.round(y1 - y0)}`,
      )
      live.current.fitted = true
    } catch {
      // no layout (tests, a hidden tab): keep the default view box
    }
  }, [])

  const placeToken = useCallback(
    (w: Vec3 | null) => {
      const L = live.current
      const g = tokenRef.current
      if (!g) return
      if (!w || !L.mats) {
        g.innerHTML = ''
        return
      }
      const p = P(w[0], w[1], w[2])
      g.innerHTML = figure.token(L.state, L.mats, p[0], p[1])
    },
    [figure],
  )

  const draw = useCallback(() => {
    const L = live.current
    if (!L.mats || !sceneRef.current) return
    const swap = L.swap ? { from: L.swap.from, to: L.swap.to, p: L.swap.p } : null
    const sc = figure.scene({ state: L.state, mats: L.mats, swap, collected: L.collected })
    const outcome = figure.readout(L.state).outcome
    if (defsRef.current) defsRef.current.innerHTML = sc.defs
    sceneRef.current.innerHTML = sc.scene
    if (labelsRef.current) labelsRef.current.innerHTML = sc.labels
    if (routeRef.current)
      routeRef.current.innerHTML =
        sc.showRoute === false
          ? ''
          : `<polyline points="${pts(sc.route.map((p) => P(p[0], p[1], p[2])))}" fill="none" stroke="${outcome === 'a' ? L.mats.a : L.mats.b}" stroke-width="1.6" stroke-dasharray="1 5" stroke-linecap="round"/>`
    svgRef.current?.setAttribute('aria-label', sc.aria)
    L.route = sc.route
    if (!L.fitted) fit()
    if (reduce) placeToken(sc.route[sc.route.length - 1] ?? null)
  }, [figure, fit, placeToken, reduce])

  // colors come from the theme: read them now and whenever it changes
  useEffect(() => {
    const read = () => {
      if (svgRef.current) live.current.mats = readMats(svgRef.current)
      draw()
    }
    read()
    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null
    mq?.addEventListener('change', read)
    const mo = new MutationObserver(read)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    void document.fonts?.ready.then(() => {
      live.current.fitted = false
      draw()
    })
    return () => {
      mq?.removeEventListener('change', read)
      mo.disconnect()
    }
  }, [draw])

  // a new state: swap the station if it changed, and start the token again
  useEffect(() => {
    const L = live.current
    const next = figure.station(state)
    if (next !== L.station && !reduce)
      L.swap = { from: L.station, to: next, p: 0, t0: performance.now() }
    L.station = next
    L.state = state
    L.cycle = null
    L.dropped = false
    draw()
  }, [state, figure, draw, reduce])

  useEffect(() => {
    if (reduce) return
    let id = 0
    const T = 2600
    const rest = 700
    const tick = (now: number) => {
      const L = live.current
      if (L.swap) {
        L.swap.p = Math.min(1, (now - L.swap.t0) / 720)
        draw()
        placeToken(null)
        if (L.swap.p >= 1) {
          L.swap = null
          draw()
          L.cycle = now
        }
      } else if (L.mats && L.route.length) {
        if (L.cycle == null) L.cycle = now
        const e = now - L.cycle
        if (e < T) placeToken(along(L.route, ease(e / T)))
        else if (e < T + rest) {
          if (!L.dropped) {
            L.dropped = true
            const k = figure.readout(L.state).outcome
            L.collected = { ...L.collected, [k]: Math.min(9, L.collected[k] + 1) }
            draw()
          }
          placeToken(null)
        } else {
          L.cycle = now
          L.dropped = false
        }
      }
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [draw, figure, placeToken, reduce])

  const r = figure.readout(state)
  // a control changed by hand: what a step set beyond the controls (a highlight) no longer applies
  const controlIds = new Set(figure.controls.map((c) => c.id))
  const set = (id: string, v: string | number | boolean) =>
    onChange({
      ...state,
      ...Object.fromEntries(Object.entries(figure.initial).filter(([k]) => !controlIds.has(k))),
      [id]: v,
    })
  return (
    <div className="an-machine">
      <div className="an-plate">
        <div className="an-stage">
          <svg ref={svgRef} viewBox="0 0 640 520" role="img" aria-label={figure.title}>
            <defs ref={defsRef} />
            <g ref={sceneRef} />
            <g ref={routeRef} />
            <g ref={tokenRef} />
            <g ref={labelsRef} />
          </svg>
        </div>
        <aside className="an-readout" aria-live="polite">
          <div className={`an-verdict an-verdict-${r.outcome}`}>
            <span className="an-v-label">{r.headLabel}</span>
            <strong>{r.head}</strong>
            <span className="an-src">{r.headSrc}</span>
          </div>
          <dl className="an-rows">
            {r.rows.map((row) => (
              <div key={row.label}>
                <dt>{row.label}</dt>
                <dd>
                  <span className={row.muted ? 'muted' : undefined}>{row.value}</span>{' '}
                  {row.src && <span className="an-src">{row.src}</span>}
                </dd>
              </div>
            ))}
          </dl>
          <p className="an-quote">{r.quote}</p>
          <p className="an-cite">{r.cite}</p>
        </aside>
      </div>
      {hint}
      <div className={hint ? 'an-controls an-controls-new' : 'an-controls'}>
        {figure.controls.map((c) => {
          if (c.kind === 'choice')
            return (
              <fieldset key={c.id} className="an-ctl">
                <legend className="an-ctl-label">{c.label}</legend>
                <div className="an-seg">
                  {c.options.map((o) => (
                    <label key={o.value}>
                      <input
                        type="radio"
                        name={`an-${c.id}`}
                        id={`an-${c.id}-${o.value}`}
                        value={o.value}
                        checked={state[c.id] === o.value}
                        onChange={() => set(c.id, o.value)}
                      />
                      <span className="an-n">{o.label}</span>
                      <span className="an-s">{o.sub}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )
          if (c.kind === 'scale') {
            const v = Number(state[c.id]) || 0
            return (
              <div key={c.id} className="an-ctl">
                <label className="an-ctl-label" htmlFor={`an-${c.id}`}>
                  {c.label}: <strong>{c.steps[v]}</strong>
                </label>
                <input
                  type="range"
                  id={`an-${c.id}`}
                  min={0}
                  max={c.steps.length - 1}
                  step={1}
                  value={v}
                  aria-valuetext={c.steps[v]}
                  onChange={(e) => set(c.id, Number(e.target.value))}
                />
                <div className="an-ticks" aria-hidden="true">
                  {c.ticks.map((x) => (
                    <span key={x}>{x}</span>
                  ))}
                </div>
              </div>
            )
          }
          return (
            <label key={c.id} className="an-switch" htmlFor={`an-${c.id}`}>
              <input
                type="checkbox"
                id={`an-${c.id}`}
                checked={state[c.id] === true}
                onChange={(e) => set(c.id, e.target.checked)}
              />
              <span>
                {c.label}
                {c.sub && <small>{c.sub}</small>}
              </span>
            </label>
          )
        })}
      </div>
    </div>
  )
}

function lineOf(sugya: Sugya, anatomy: Anatomy, line: number) {
  return sugya.segments.find((s) => s.ref === `${anatomy.ref}:${line}`)
}

/** The give-and-take: the steps in two lanes, and the one chosen, with its line and commentary. */
function Flow({
  anatomy,
  sugya,
  step,
  onStep,
  onShowInDaf,
  onRun,
}: {
  anatomy: Anatomy
  sugya: Sugya
  step: number
  onStep: (i: number) => void
  onShowInDaf: (ref: string) => void
  onRun: (set: FigureState) => void
}) {
  const { t } = useI18n()
  const s: Step | undefined = anatomy.steps[step]
  const seg = s && lineOf(sugya, anatomy, s.line)
  const he = seg?.texts.find((x) => x.language === 'he')
  const en = seg?.texts.find((x) => x.language === 'en')
  const comm = (work: 'Rashi' | 'Tosafot', ids: string[]) =>
    ids
      .map((id) =>
        seg?.commentary.find(
          (c) => c.ref === `${work} on ${anatomy.ref}:${id}` && c.language === 'he',
        ),
      )
      .filter((c) => c !== undefined)
  const rashi = s ? comm('Rashi', s.rashi) : []
  const tosafot = s ? comm('Tosafot', s.tosafot) : []
  const onKey = (e: KeyboardEvent) => {
    const dir =
      e.key === 'ArrowDown' || e.key === 'ArrowLeft'
        ? 1
        : e.key === 'ArrowUp' || e.key === 'ArrowRight'
          ? -1
          : 0
    if (!dir) return
    e.preventDefault()
    const n = Math.max(0, Math.min(anatomy.steps.length - 1, step + dir))
    onStep(n)
    document.getElementById(`an-step-${n}`)?.focus({ preventScroll: true })
  }
  return (
    <div className="an-walk">
      <div className="an-flow" onKeyDown={onKey}>
        <div className="an-lane-head">{anatomy.laneA}</div>
        <div className="an-lane-head an-b">{anatomy.laneB}</div>
        {anatomy.steps.map((x, i) => (
          <button
            key={`${x.line}-${x.kind}`}
            id={`an-step-${i}`}
            type="button"
            className={`an-node an-${x.lane}`}
            aria-current={i === step}
            onClick={() => onStep(i)}
          >
            <span className="an-k">
              <b>{x.kind}</b>
              <span>
                {x.who} · {t('line')} {x.line}
              </span>
            </span>
            <span className="an-q">{x.short}</span>
          </button>
        ))}
      </div>
      {s && (
        <article className="an-detail" aria-live="polite">
          <div className="an-d-meta">
            <span>{s.kind}</span>
            <span>{s.who}</span>
            <bdi className="an-mono">
              {anatomy.ref}:{s.line}
            </bdi>
          </div>
          <h4>{s.title}</h4>
          <p className="an-gloss">{s.gloss}</p>
          {he && (
            <p className="an-he-line">
              <Marked text={he.text} mark={s.mark} />
            </p>
          )}
          {en && (
            <details className="an-en" open>
              <summary>
                English: <bdi>{en.version}</bdi>
              </summary>
              <p dir="ltr" lang="en">
                {en.text}
              </p>
            </details>
          )}
          {rashi.length > 0 && (
            <div className="an-comm">
              <h5>רש״י</h5>
              {rashi.map((c) => (
                <p key={c.ref}>{c.text}</p>
              ))}
            </div>
          )}
          {tosafot.length > 0 && (
            <div className="an-comm">
              <h5>תוספות {s.tosafotNote && <span className="an-flag">{s.tosafotNote}</span>}</h5>
              {tosafot.map((c) => (
                <p key={c.ref}>{c.text}</p>
              ))}
            </div>
          )}
          <div className="an-d-nav">
            <span className="an-count an-mono">
              {step + 1} / {anatomy.steps.length}
            </span>
            <button
              type="button"
              className="btn secondary"
              onClick={() => onShowInDaf(`${anatomy.ref}:${s.line}`)}
            >
              {t('showInDaf')}
            </button>
            {s.set && anatomy.figure && (
              <button type="button" className="btn secondary" onClick={() => s.set && onRun(s.set)}>
                <Cog size={15} aria-hidden="true" />
                {t('runInMachine')}
              </button>
            )}
            <button
              type="button"
              className="btn secondary"
              disabled={step === 0}
              onClick={() => onStep(step - 1)}
            >
              {t('previous')}
            </button>
            <button
              type="button"
              className="btn"
              disabled={step === anatomy.steps.length - 1}
              onClick={() => onStep(step + 1)}
            >
              {t('next')}
            </button>
          </div>
        </article>
      )}
    </div>
  )
}

/** The amud in parts, each as wide as its share of the text. */
function Amud({ anatomy, sugya }: { anatomy: Anatomy; sugya: Sugya }) {
  const { t } = useI18n()
  const [chosen, setChosen] = useState(anatomy.focus)
  const size = (lines: number[]) =>
    lines.reduce(
      (n, l) =>
        n + (lineOf(sugya, anatomy, l)?.texts.find((x) => x.language === 'he')?.text.length ?? 0),
      0,
    )
  const part = anatomy.parts[chosen]
  return (
    <>
      <div className="an-strip" role="tablist" aria-label={t('theAmud')}>
        {anatomy.parts.map((p, i) => (
          <button
            key={p.name}
            type="button"
            role="tab"
            id={`an-part-${i}`}
            aria-selected={i === chosen}
            className="an-part"
            style={{ flexGrow: Math.max(1, size(p.lines)) }}
            onClick={() => setChosen(i)}
          >
            <span className="an-ln">
              {p.lines.length > 1
                ? `${p.lines[0]}–${p.lines[p.lines.length - 1]}`
                : String(p.lines[0])}
            </span>
            <span className="an-nm">{p.name}</span>
          </button>
        ))}
      </div>
      {part && (
        <div className="an-part-text" role="tabpanel" aria-labelledby={`an-part-${chosen}`}>
          <h4>
            {part.name} <span className="an-mono">{part.sub}</span>
          </h4>
          <p>{part.text}</p>
        </div>
      )}
    </>
  )
}

/** The anatomy of the amud on the page: the machine, the give-and-take, and the whole amud. */
export function AnatomyPanel({
  anatomy,
  sugya,
  step,
  onStep,
  onShowInDaf,
}: {
  anatomy: Anatomy
  sugya: Sugya
  step: number
  onStep: (i: number) => void
  onShowInDaf: (ref: string) => void
}) {
  const { t } = useI18n()
  const figure = anatomy.figure
  const [figState, setFigState] = useState<FigureState>(figure?.initial ?? {})
  const machineRef = useRef<HTMLElement>(null)
  const [guide, setGuide] = useState(() => !remembered('chavruta-anatomy-guide'))
  const [tried, setTried] = useState(() => remembered('chavruta-machine-tried'))
  const closeGuide = () => {
    remember('chavruta-anatomy-guide')
    setGuide(false)
  }
  const onMachine = (s: FigureState) => {
    if (!tried) {
      remember('chavruta-machine-tried')
      setTried(true)
    }
    setFigState(s)
  }
  return (
    <section className="an-panel card" dir="rtl" lang="he" aria-label={t('anatomy')}>
      <header className="an-head">
        <span className="an-badge">
          <Sparkles size={13} aria-hidden="true" />
          {anatomy.generated ? t('anatomyGenerated') : t('anatomyNote')}
        </span>
        <h3>{anatomy.title}</h3>
        <p className="an-lede">{anatomy.lede}</p>
        {anatomy.caveats && anatomy.caveats.length > 0 && (
          <ul className="an-caveats">
            {anatomy.caveats.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        )}
        {guide ? (
          <aside className="an-guide" aria-label={t('guideTitle')}>
            <div className="an-guide-head">
              <strong>
                <CircleHelp size={16} aria-hidden="true" />
                {t('guideTitle')}
              </strong>
              <button
                type="button"
                className="icon-btn"
                aria-label={t('guideClose')}
                title={t('guideClose')}
                onClick={closeGuide}
              >
                <X size={16} />
              </button>
            </div>
            <ol>
              {figure && (
                <li>
                  <b>{t('guideMachine')}</b> {t('guideMachineText')}
                </li>
              )}
              <li>
                <b>{t('theFlow')}</b> {t('guideFlowText')}
              </li>
              <li>
                <b>{t('theAmud')}</b> {t('guideAmudText')}
              </li>
            </ol>
            <button type="button" className="btn soft" onClick={closeGuide}>
              {t('guideClose')}
            </button>
          </aside>
        ) : (
          <button type="button" className="ghost an-guide-open" onClick={() => setGuide(true)}>
            <CircleHelp size={15} aria-hidden="true" />
            {t('guideTitle')}
          </button>
        )}
      </header>
      {figure && (
        <section className="an-fig" ref={machineRef}>
          <div className="an-fig-head">
            <span className="an-fig-no">FIG. 1</span>
            <h4>{figure.title}</h4>
            <span className="an-hint">{figure.hint}</span>
          </div>
          <Machine
            figure={figure}
            state={figState}
            onChange={onMachine}
            hint={
              tried ? undefined : (
                <p className="an-try" role="note">
                  <MousePointerClick size={16} aria-hidden="true" />
                  {t('machineTry')}
                </p>
              )
            }
          />
        </section>
      )}
      <section className="an-fig">
        <div className="an-fig-head">
          <span className="an-fig-no">FIG. {figure ? 2 : 1}</span>
          <h4>{t('theFlow')}</h4>
          <span className="an-hint">{t('flowHint')}</span>
        </div>
        <Flow
          anatomy={anatomy}
          sugya={sugya}
          step={step}
          onStep={onStep}
          onShowInDaf={onShowInDaf}
          onRun={(set) => {
            setFigState((s) => ({ ...s, ...set }))
            machineRef.current?.scrollIntoView?.({
              behavior: reducedMotion() ? 'auto' : 'smooth',
              block: 'start',
            })
          }}
        />
      </section>
      <section className="an-fig">
        <div className="an-fig-head">
          <span className="an-fig-no">FIG. {figure ? 3 : 2}</span>
          <h4>{t('theAmud')}</h4>
          <span className="an-hint">{t('amudHint')}</span>
        </div>
        <Amud anatomy={anatomy} sugya={sugya} />
      </section>
      <p className="an-foot muted small">{t('anatomyCheck')}</p>
    </section>
  )
}
