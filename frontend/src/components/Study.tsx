import {
  BookOpenText,
  CalendarDays,
  Check,
  ExternalLink,
  Layers,
  ListChecks,
  Plus,
  RotateCw,
  Trash2,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAccount } from '../account'
import { anatomyOf } from '../anatomy'
import { api, del, post } from '../api'
import { useAttempt } from '../errors'
import { useI18n, type Key } from '../i18n'
import { placeLabel, sectionOf } from '../places'
import type { Card, DafYomi, Lang, PlanSummary, PlanToday, WorkInfo } from '../types'
import { EmptyState } from '../ui'
import { ErrorNotice } from './ErrorNotice'
import { NeedsAccount } from './Guest'
import { Place } from './Place'

/** Opens a daf at the line its ref names, or at a step of its anatomy. */
type Open = (ref: string, step?: number) => void

function Review({ onOpen }: { onOpen: Open }) {
  const { t } = useI18n()
  const [due, setDue] = useState<Card[] | null>(null)
  const [revealed, setRevealed] = useState(false)
  const { failed, attempt } = useAttempt()
  const load = () => api<Card[]>('/api/cards?due=true').then(setDue)
  useEffect(() => {
    attempt(load)
  }, [])
  const card = due?.[0]
  const step = card?.step ?? null
  // where the words of a card from a step come from; an anatomy written by hand needs no notice
  const written = card && step !== null && !anatomyOf(sectionOf(card.ref))
  // the button that was pressed is gone: the focus goes to what it brought, the answer or the next card
  const face = useRef<HTMLDivElement>(null)
  const pressed = useRef(false)
  useLayoutEffect(() => {
    if (pressed.current) face.current?.focus({ preventScroll: true })
    pressed.current = false
  }, [revealed, card?.id])
  const grade = (g: number) => {
    if (!card) return
    pressed.current = true
    attempt(async () => {
      await post(`/api/cards/${card.id}/review`, { grade: g })
      setRevealed(false)
      await load()
    })
  }
  return (
    <section className="card review-card">
      <h3 className="card-title">
        <Layers size={19} aria-hidden="true" />
        {t('dueCards')}
        {due && <span className="count">{due.length}</span>}
      </h3>
      {failed && <ErrorNotice error={failed.error} onRetry={failed.again} />}
      {due?.length === 0 && !failed && (
        <EmptyState icon={<Check size={24} />} title={t('noDue')}>
          {t('noDueHint')}
        </EmptyState>
      )}
      {card && (
        <div className="flashcard">
          <div className="face" ref={face} tabIndex={-1}>
            <p className="muted small">
              <Place of={card.ref} />
            </p>
            <p className="front" dir="auto">
              {card.front}
            </p>
            {revealed && (
              <p className="back" dir="auto">
                {card.back}
              </p>
            )}
            {written && card.anatomy !== 'reviewed' && (
              <p className="muted small">{t('cardFromDraft')}</p>
            )}
            {written && card.changed && <p className="muted small">{t('cardChanged')}</p>}
          </div>
          {revealed ? (
            <div className="grades">
              <button type="button" className="again" onClick={() => grade(1)}>
                {t('again')}
              </button>
              <button type="button" className="hard" onClick={() => grade(3)}>
                {t('hard')}
              </button>
              <button type="button" className="good" onClick={() => grade(4)}>
                {t('good')}
              </button>
              <button type="button" className="easy" onClick={() => grade(5)}>
                {t('easy')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn"
              onClick={() => {
                pressed.current = true
                setRevealed(true)
              }}
            >
              {t('show')}
            </button>
          )}
          {revealed && (
            <button
              type="button"
              className="ghost card-open"
              onClick={() => (step === null ? onOpen(card.ref) : onOpen(sectionOf(card.ref), step))}
            >
              <BookOpenText size={16} aria-hidden="true" />
              {t(step === null ? 'openLine' : 'openStep')}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

/** A plan's name. The server keeps it in English ("Berakhot, 1 a day"); a Hebrew reader gets it in
 * theirs. */
function planTitle(plan: PlanSummary, lang: Lang, t: (k: Key) => string): string {
  if (plan.kind === 'daf_yomi') return t('dafYomi')
  const m = /^(.+), (\d+) a day$/.exec(plan.title)
  if (lang !== 'he' || !m?.[1]) return plan.title
  return `${placeLabel(m[1], lang)}, ${m[2]} ${t('perDay')}`
}

function PlanCard({
  plan,
  onOpen,
  onDeleted,
}: {
  plan: PlanSummary
  onOpen: Open
  onDeleted: () => void
}) {
  const { t, lang } = useI18n()
  const [today, setToday] = useState<PlanToday | null>(null)
  const { failed, attempt } = useAttempt()
  const load = () => api<PlanToday>(`/api/plans/${plan.id}/today`).then(setToday)
  useEffect(() => {
    attempt(load)
  }, [plan.id])
  return (
    <div className="plan">
      <div className="plan-head">
        <strong>{planTitle(plan, lang, t)}</strong>
        {today?.total ? (
          <span className="muted small">
            {t('progress')}: {today.done}/{today.total}
          </span>
        ) : null}
        <button
          type="button"
          className="icon-btn"
          aria-label={t('delete')}
          title={t('delete')}
          onClick={() => attempt(() => del(`/api/plans/${plan.id}`).then(onDeleted))}
        >
          <Trash2 size={16} />
        </button>
      </div>
      {today?.total ? (
        <div
          className="progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={today.total}
          aria-valuenow={today.done}
        >
          <i style={{ width: `${Math.round((100 * today.done) / today.total)}%` }} />
        </div>
      ) : null}
      <ul>
        {today?.units.map((u) => (
          <li key={u.ref} className={u.done ? 'done' : ''}>
            <button type="button" className="link" onClick={() => onOpen(u.ref)}>
              <Place of={u.ref} />
            </button>
            {!u.done && (
              <button
                type="button"
                className="btn secondary small"
                onClick={() =>
                  attempt(() => post(`/api/plans/${plan.id}/progress`, { unit: u.ref }).then(load))
                }
              >
                <Check size={15} aria-hidden="true" />
                {t('done')}
              </button>
            )}
          </li>
        ))}
      </ul>
      {failed && <ErrorNotice error={failed.error} onRetry={failed.again} />}
    </div>
  )
}

/** Today's daf, for anyone. `onFollow` adds it as a study plan, where that can be done. */
function DafCard({ onOpen, onFollow }: { onOpen: Open; onFollow?: (() => void) | undefined }) {
  const { t } = useI18n()
  const [daf, setDaf] = useState<DafYomi | null>(null)
  const { failed, attempt } = useAttempt()
  const load = () => {
    setDaf(null)
    attempt(() => api<DafYomi>('/api/daf-yomi').then(setDaf))
  }
  useEffect(load, [])
  // the calendar comes from Sefaria: without it the server answers with no daf
  const missing = !!failed || (daf !== null && !daf.ref)
  return (
    <section className="daf-card">
      <div>
        <span className="eyebrow">
          <CalendarDays size={16} aria-hidden="true" />
          {t('dafYomi')}
        </span>
        {missing ? (
          <p className="daf-note" role="alert">
            {t('dafYomiMissing')}
          </p>
        ) : (
          <div className="daf-name">{daf?.ref ? <Place of={daf.ref} /> : '…'}</div>
        )}
        {daf?.ref && !daf.in_library && <p className="daf-note">{t('notInLibrary')}</p>}
      </div>
      <div className="daf-actions">
        {missing && (
          <button type="button" className="btn" onClick={load}>
            <RotateCw size={16} aria-hidden="true" />
            {t('tryAgain')}
          </button>
        )}
        {daf?.open && (
          <button type="button" className="btn" onClick={() => daf.open && onOpen(daf.open)}>
            <BookOpenText size={16} aria-hidden="true" />
            {t('learnDaf')}
          </button>
        )}
        {daf?.ref && !daf.in_library && daf.url && (
          <a className="btn outline" href={daf.url} target="_blank" rel="noreferrer noopener">
            {t('openInSefaria')}
            <ExternalLink size={15} aria-hidden="true" />
          </a>
        )}
        {onFollow && (
          <button type="button" className="btn outline" onClick={onFollow}>
            <Plus size={16} aria-hidden="true" />
            {t('dafYomi')}
          </button>
        )}
      </div>
    </section>
  )
}

export function Study({ onOpen }: { onOpen: Open }) {
  const { guest } = useAccount()
  if (!guest) return <MyStudy onOpen={onOpen} />
  return (
    <div className="guest-screen">
      <DafCard onOpen={onOpen} />
      <NeedsAccount need="study" />
    </div>
  )
}

function MyStudy({ onOpen }: { onOpen: Open }) {
  const { t, lang } = useI18n()
  const [plans, setPlans] = useState<PlanSummary[]>([])
  const [works, setWorks] = useState<WorkInfo[]>([])
  const [work, setWork] = useState('')
  const [perDay, setPerDay] = useState(1)
  const { failed, attempt } = useAttempt()
  const loadPlans = () => api<PlanSummary[]>('/api/plans').then(setPlans)
  const load = async () => {
    await loadPlans()
    const w = await api<WorkInfo[]>('/api/works')
    setWorks(w)
    setWork(w[0]?.title ?? '')
  }
  useEffect(() => {
    attempt(load)
  }, [])
  return (
    <div className="study">
      <DafCard
        onOpen={onOpen}
        onFollow={
          plans.some((p) => p.kind === 'daf_yomi')
            ? undefined
            : () => attempt(() => post('/api/plans', { kind: 'daf_yomi' }).then(loadPlans))
        }
      />
      <Review onOpen={onOpen} />
      <section className="card plans-card">
        <h3 className="card-title">
          <ListChecks size={19} aria-hidden="true" />
          {t('plans')}
          <span className="count">{plans.length}</span>
        </h3>
        {failed && <ErrorNotice error={failed.error} onRetry={failed.again} />}
        {plans.length === 0 && !failed && <p className="muted small">{t('noPlans')}</p>}
        {plans.map((p) => (
          <PlanCard key={p.id} plan={p} onOpen={onOpen} onDeleted={() => void loadPlans()} />
        ))}
        <form
          className="new-plan"
          onSubmit={(e) => {
            e.preventDefault()
            attempt(() =>
              post('/api/plans', { kind: 'work', work_title: work, per_day: perDay }).then(
                loadPlans,
              ),
            )
          }}
        >
          <strong>{t('newPlan')}:</strong>
          <select value={work} onChange={(e) => setWork(e.target.value)} aria-label={t('works')}>
            {works.map((w) => (
              <option key={w.title} value={w.title}>
                {lang === 'he' ? w.he_title : w.title}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            max={50}
            value={perDay}
            onChange={(e) => setPerDay(Number(e.target.value))}
            aria-label={t('perDay')}
          />
          <span className="muted small">{t('perDay')}</span>
          <button type="submit" aria-label={t('newPlan')}>
            <Plus size={16} aria-hidden="true" />
          </button>
        </form>
      </section>
    </div>
  )
}
