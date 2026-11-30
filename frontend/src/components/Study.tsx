import {
  BookOpenText,
  CalendarDays,
  Check,
  ExternalLink,
  Layers,
  ListChecks,
  Plus,
  Trash2,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, del, post } from '../api'
import { useI18n } from '../i18n'
import type { Card, DafYomi, PlanSummary, PlanToday, WorkInfo } from '../types'
import { EmptyState } from '../ui'

function Review() {
  const { t } = useI18n()
  const [due, setDue] = useState<Card[]>([])
  const [revealed, setRevealed] = useState(false)
  const load = () => api<Card[]>('/api/cards?due=true').then(setDue)
  useEffect(() => {
    void load()
  }, [])
  const card = due[0]
  const grade = async (g: number) => {
    if (!card) return
    await post(`/api/cards/${card.id}/review`, { grade: g })
    setRevealed(false)
    await load()
  }
  return (
    <section className="card review-card">
      <h3 className="card-title">
        <Layers size={19} aria-hidden="true" />
        {t('dueCards')}
        <span className="count">{due.length}</span>
      </h3>
      {!card && <EmptyState icon={<Check size={24} />} title={t('noDue')} />}
      {card && (
        <div className="flashcard">
          <div className="face">
            <p className="muted small">
              <bdi>{card.ref}</bdi>
            </p>
            <p className="front" dir="auto">
              {card.front}
            </p>
            {revealed && (
              <p className="back" dir="auto">
                {card.back}
              </p>
            )}
          </div>
          {revealed ? (
            <div className="grades">
              <button type="button" className="again" onClick={() => void grade(1)}>
                {t('again')}
              </button>
              <button type="button" className="hard" onClick={() => void grade(3)}>
                {t('hard')}
              </button>
              <button type="button" className="good" onClick={() => void grade(4)}>
                {t('good')}
              </button>
              <button type="button" className="easy" onClick={() => void grade(5)}>
                {t('easy')}
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setRevealed(true)}>
              {t('show')}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

function PlanCard({
  plan,
  onOpen,
  onDeleted,
}: {
  plan: PlanSummary
  onOpen: (ref: string) => void
  onDeleted: () => void
}) {
  const { t } = useI18n()
  const [today, setToday] = useState<PlanToday | null>(null)
  const load = () => api<PlanToday>(`/api/plans/${plan.id}/today`).then(setToday)
  useEffect(() => {
    void load()
  }, [plan.id])
  return (
    <div className="plan">
      <div className="plan-head">
        <strong>{plan.title}</strong>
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
          onClick={() => void del(`/api/plans/${plan.id}`).then(onDeleted)}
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
              <bdi>{u.ref}</bdi>
            </button>
            {!u.done && (
              <button
                type="button"
                className="btn secondary small"
                onClick={() =>
                  void post(`/api/plans/${plan.id}/progress`, { unit: u.ref }).then(load)
                }
              >
                <Check size={15} aria-hidden="true" />
                {t('done')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Study({ onOpen }: { onOpen: (ref: string) => void }) {
  const { t, lang } = useI18n()
  const [daf, setDaf] = useState<DafYomi | null>(null)
  const [plans, setPlans] = useState<PlanSummary[]>([])
  const [works, setWorks] = useState<WorkInfo[]>([])
  const [work, setWork] = useState('')
  const [perDay, setPerDay] = useState(1)
  const loadPlans = () => api<PlanSummary[]>('/api/plans').then(setPlans)
  useEffect(() => {
    void api<DafYomi>('/api/daf-yomi')
      .then(setDaf)
      .catch(() => undefined)
    void loadPlans()
    void api<WorkInfo[]>('/api/works').then((w) => {
      setWorks(w)
      setWork(w[0]?.title ?? '')
    })
  }, [])
  return (
    <div className="study">
      <section className="daf-card">
        <div>
          <span className="eyebrow">
            <CalendarDays size={16} aria-hidden="true" />
            {t('dafYomi')}
          </span>
          <div className="daf-name">{daf?.ref ? <bdi>{daf.ref}</bdi> : '…'}</div>
          {daf?.ref && !daf.in_library && <p className="daf-note">{t('notInLibrary')}</p>}
        </div>
        <div className="daf-actions">
          {daf?.ref && daf.in_library && (
            <button type="button" className="btn" onClick={() => daf.ref && onOpen(daf.ref)}>
              <BookOpenText size={16} aria-hidden="true" />
              {t('learnDaf')}
            </button>
          )}
          {daf?.ref && !daf.in_library && daf.url && (
            <a className="btn" href={daf.url} target="_blank" rel="noreferrer noopener">
              {t('openInSefaria')}
              <ExternalLink size={15} aria-hidden="true" />
            </a>
          )}
          {!plans.some((p) => p.kind === 'daf_yomi') && (
            <button
              type="button"
              className="btn outline"
              onClick={() => void post('/api/plans', { kind: 'daf_yomi' }).then(loadPlans)}
            >
              <Plus size={16} aria-hidden="true" />
              {t('dafYomi')}
            </button>
          )}
        </div>
      </section>
      <section className="card plans-card">
        <h3 className="card-title">
          <ListChecks size={19} aria-hidden="true" />
          {t('plans')}
          <span className="count">{plans.length}</span>
        </h3>
        {plans.length === 0 && <p className="muted small">{t('noPlans')}</p>}
        {plans.map((p) => (
          <PlanCard key={p.id} plan={p} onOpen={onOpen} onDeleted={() => void loadPlans()} />
        ))}
        <form
          className="new-plan"
          onSubmit={(e) => {
            e.preventDefault()
            void post('/api/plans', { kind: 'work', work_title: work, per_day: perDay }).then(
              loadPlans,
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
      <Review />
    </div>
  )
}
