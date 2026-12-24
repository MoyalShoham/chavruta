import { Check, Flag, Pencil, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import type { AnatomyResponse } from '../anatomy/generated'
import type { Anatomy, Step } from '../anatomy/types'
import { ApiError, post, put } from '../api'
import { useI18n } from '../i18n'

export interface ReviewProps {
  isAdmin: boolean
  /** the anatomy changed on the server (reviewed, corrected, a report resolved): read it again */
  onChanged: () => void
}

/** Whether a written anatomy was checked by a person, and the admin's controls for it. */
export function ReviewBar({ anatomy, review }: { anatomy: Anatomy; review: ReviewProps }) {
  const { t, lang } = useI18n()
  const [error, setError] = useState<string | null>(null)
  const r = anatomy.review
  if (!r) return null
  const setStatus = (status: 'draft' | 'reviewed') =>
    post<AnatomyResponse>('/api/anatomy/review', { ref: anatomy.ref, status })
      .then(() => review.onChanged())
      .catch((e: unknown) => setError(e instanceof ApiError ? e.message : String(e)))
  const resolve = (id: number) =>
    post<void>(`/api/anatomy/reports/${id}/resolve`, {})
      .then(review.onChanged)
      .catch((e: unknown) => setError(e instanceof ApiError ? e.message : String(e)))
  const date = r.reviewedAt
    ? new Date(r.reviewedAt).toLocaleDateString(lang === 'he' ? 'he-IL' : 'en-GB')
    : ''
  return (
    <div className={`an-review an-review-${r.status}`}>
      <p>
        {r.status === 'reviewed' ? (
          <>
            <ShieldCheck size={15} aria-hidden="true" />
            {t('reviewedBy')} {r.reviewedBy} {date && `· ${date}`}
          </>
        ) : (
          <>
            <Flag size={15} aria-hidden="true" />
            {t('draftNotReviewed')}
          </>
        )}
        {r.corrections > 0 && (
          <span className="muted">
            {' '}
            · {r.corrections} {t('corrections')}
          </span>
        )}
      </p>
      {review.isAdmin && (
        <button
          type="button"
          className="btn soft"
          onClick={() => void setStatus(r.status === 'reviewed' ? 'draft' : 'reviewed')}
        >
          <Check size={15} aria-hidden="true" />
          {r.status === 'reviewed' ? t('backToDraft') : t('markReviewed')}
        </button>
      )}
      {review.isAdmin && r.reports && r.reports.length > 0 && (
        <ul className="an-reports" aria-label={t('reports')}>
          {r.reports.map((x) => (
            <li key={x.id}>
              <span className="muted small">
                {x.step === null ? t('wholeAnatomy') : `${t('step')} ${x.step + 1}`}
              </span>
              <span dir="auto">{x.body}</span>
              <button type="button" className="ghost" onClick={() => void resolve(x.id)}>
                {t('resolve')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="notice notice-error">{error}</p>}
    </div>
  )
}

const FIELDS = ['kind', 'who', 'title', 'gloss'] as const

/** Under a step of a written anatomy: report a mistake, or (admin) correct its words. */
export function StepReview({
  anatomy,
  index,
  step,
  review,
}: {
  anatomy: Anatomy
  index: number
  step: Step
  review: ReviewProps
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [body, setBody] = useState('')
  const [sent, setSent] = useState(false)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : String(e))

  if (!anatomy.review) return null
  if (!open)
    return (
      <div className="an-step-review">
        <button
          type="button"
          className="ghost"
          onClick={() => {
            setOpen(true)
            setSent(false)
            setDraft(Object.fromEntries(FIELDS.map((f) => [f, String(step[f])])))
          }}
        >
          {review.isAdmin ? (
            <Pencil size={14} aria-hidden="true" />
          ) : (
            <Flag size={14} aria-hidden="true" />
          )}
          {review.isAdmin ? t('correctStep') : t('reportMistake')}
        </button>
        {sent && <span className="muted small">{t('reportSent')}</span>}
      </div>
    )

  if (review.isAdmin)
    return (
      <form
        className="an-step-review an-correct"
        onSubmit={(e) => {
          e.preventDefault()
          const changed = FIELDS.filter((f) => draft[f]?.trim() && draft[f] !== String(step[f]))
          void changed
            .reduce<Promise<AnatomyResponse | null>>(
              (p, field) =>
                p.then(() =>
                  put<AnatomyResponse>('/api/anatomy/steps', {
                    ref: anatomy.ref,
                    step: index,
                    field,
                    value: draft[field],
                  }),
                ),
              Promise.resolve(null),
            )
            .then((last) => {
              if (last) review.onChanged()
              setOpen(false)
            })
            .catch(fail)
        }}
      >
        {FIELDS.map((f) => (
          <label key={f}>
            <span>{t(`field_${f}`)}</span>
            {f === 'gloss' ? (
              <textarea
                value={draft[f] ?? ''}
                rows={3}
                dir="auto"
                onChange={(e) => setDraft({ ...draft, [f]: e.target.value })}
              />
            ) : (
              <input
                value={draft[f] ?? ''}
                dir="auto"
                onChange={(e) => setDraft({ ...draft, [f]: e.target.value })}
              />
            )}
          </label>
        ))}
        <div className="row">
          <button type="submit" className="btn">
            {t('save')}
          </button>
          <button type="button" className="btn secondary" onClick={() => setOpen(false)}>
            {t('cancel')}
          </button>
        </div>
        {error && <p className="notice notice-error">{error}</p>}
      </form>
    )

  return (
    <form
      className="an-step-review"
      onSubmit={(e) => {
        e.preventDefault()
        post('/api/anatomy/reports', { ref: anatomy.ref, step: index, body })
          .then(() => {
            setBody('')
            setOpen(false)
            setSent(true)
          })
          .catch(fail)
      }}
    >
      <textarea
        value={body}
        rows={2}
        dir="auto"
        aria-label={t('reportMistake')}
        placeholder={t('reportPlaceholder')}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="row">
        <button type="submit" className="btn" disabled={!body.trim()}>
          {t('send')}
        </button>
        <button type="button" className="btn secondary" onClick={() => setOpen(false)}>
          {t('cancel')}
        </button>
      </div>
      {error && <p className="notice notice-error">{error}</p>}
    </form>
  )
}
