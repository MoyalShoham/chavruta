import { Check, Flag, Pencil, ShieldCheck } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import type { AnatomyResponse } from '../anatomy/generated'
import type { Anatomy, OpenReport, Step } from '../anatomy/types'
import { Personal, useAccount, useForget } from '../account'
import { post, put } from '../api'
import { useAttempt } from '../errors'
import { useI18n } from '../i18n'
import { ErrorNotice } from './ErrorNotice'
import { useNeedsAccount } from './Guest'
import { Place } from './Place'

export interface ReviewProps {
  isAdmin: boolean
  /** the anatomy changed on the server (checked, corrected, a report dealt with): read it again */
  onChanged: () => void
}

/** The learners' reports, each with the step it is about and a way to put it aside (admin only). */
export function Reports({
  reports,
  onOpen,
  onResolved,
}: {
  reports: (OpenReport & { ref?: string })[]
  /** open the step a report is about */
  onOpen: (r: OpenReport & { ref?: string }) => void
  onResolved: () => void
}) {
  const { t } = useI18n()
  const { failed, attempt } = useAttempt()
  const resolve = (id: number) =>
    attempt(() => post<void>(`/api/anatomy/reports/${id}/resolve`, {}).then(onResolved))
  return (
    <>
      <ul className="an-reports" aria-label={t('reports')}>
        {reports.map((r) => {
          const where = r.step === null ? t('wholeAnatomy') : `${t('step')} ${r.step + 1}`
          return (
            <li key={r.id}>
              <button type="button" className="ghost" onClick={() => onOpen(r)}>
                {r.ref && <Place of={r.ref} />} {where}
              </button>
              <span className="an-report-body" dir="auto">
                {r.body}
              </span>
              <button type="button" className="btn soft" onClick={() => resolve(r.id)}>
                <Check size={15} aria-hidden="true" />
                {t('resolve')}
              </button>
            </li>
          )
        })}
      </ul>
      {failed && (
        <ErrorNotice lead={t('changeFailed')} error={failed.error} onRetry={failed.again} />
      )}
    </>
  )
}

/** the name of the built-in admin account (services.ensure_users), which says nothing to a learner */
const SITE_ADMIN = 'Admin'

/** Whether a person checked a written anatomy against the daf, and the admin's controls for it. */
export function ReviewBar({
  anatomy,
  review,
  onStep,
}: {
  anatomy: Anatomy
  review: ReviewProps
  onStep: (i: number) => void
}) {
  const { t, lang } = useI18n()
  const { away } = useAccount()
  const [busy, setBusy] = useState(false)
  const { failed, attempt } = useAttempt()
  const r = anatomy.review
  if (!r) return null
  const checked = r.status === 'reviewed'
  const setStatus = () =>
    attempt(() => {
      setBusy(true)
      return post<AnatomyResponse>('/api/anatomy/review', {
        ref: anatomy.ref,
        status: checked ? 'draft' : 'reviewed',
      })
        .then(review.onChanged)
        .finally(() => setBusy(false))
    })
  const date = r.reviewedAt
    ? new Date(r.reviewedAt).toLocaleDateString(lang === 'he' ? 'he-IL' : 'en-GB')
    : ''
  const says = checked
    ? [
        r.reviewedBy && !away
          ? `${t('reviewedBy')} ${r.reviewedBy === SITE_ADMIN ? t('siteAdmin') : r.reviewedBy}`
          : t('reviewedBySomeone'),
        ...(date ? [date] : []),
      ]
    : [t('draftNotReviewed')]
  if (r.corrections > 0)
    says.push(r.corrections === 1 ? t('oneCorrection') : `${r.corrections} ${t('corrections')}`)
  return (
    <div className={`an-review an-review-${r.status}`}>
      <p>
        {checked ? (
          <ShieldCheck size={15} aria-hidden="true" />
        ) : (
          <Flag size={15} aria-hidden="true" />
        )}
        <span>
          {says.join(' · ')}
          {!checked && !review.isAdmin && `. ${t('draftReport')}`}
        </span>
      </p>
      {review.isAdmin && (
        <button type="button" className="btn soft" disabled={busy} onClick={setStatus}>
          <Check size={15} aria-hidden="true" />
          {checked ? t('backToDraft') : t('markReviewed')}
        </button>
      )}
      {review.isAdmin && r.reports && r.reports.length > 0 && (
        <Personal>
          <Reports
            reports={r.reports}
            onOpen={(x) => {
              const i = x.step ?? 0
              onStep(i)
              document.getElementById(`an-step-${i}`)?.scrollIntoView?.({ block: 'center' })
            }}
            onResolved={review.onChanged}
          />
        </Personal>
      )}
      {failed && (
        <ErrorNotice lead={t('changeFailed')} error={failed.error} onRetry={failed.again} />
      )}
    </div>
  )
}

/** Under a step of a written anatomy: a learner reports a mistake, the admin corrects its words. A
 * guest sees that a mistake can be reported, and what it takes. */
export function StepReview({
  anatomy,
  index,
  step,
  review,
  onWrite,
}: {
  anatomy: Anatomy
  index: number
  step: Step
  review: ReviewProps
  /** a form was opened: the sugya must stop playing, or its next step takes the text away */
  onWrite: () => void
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)
  const { need, stops, prompt } = useNeedsAccount()
  const opener = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(false)
  // the keyboard goes back to the button as the form closes: there is no moment when it is nowhere
  useLayoutEffect(() => {
    if (wasOpen.current && !open) opener.current?.focus()
    wasOpen.current = open
  }, [open])
  useForget(() => {
    setOpen(false)
    setSent(false)
  })

  if (!anatomy.review) return null
  const close = () => setOpen(false)
  if (open)
    return (
      <Personal>
        {review.isAdmin ? (
          <CorrectForm
            anatomy={anatomy}
            index={index}
            step={step}
            onClose={close}
            onChanged={review.onChanged}
          />
        ) : (
          <ReportForm
            anatomy={anatomy}
            index={index}
            onClose={close}
            onSent={() => {
              setSent(true)
              close()
            }}
          />
        )}
      </Personal>
    )
  const Icon = review.isAdmin ? Pencil : Flag
  return (
    <div className="an-step-review">
      <button
        ref={opener}
        type="button"
        className="ghost"
        aria-expanded={need !== null}
        onClick={(e) => {
          if (stops('report', e.currentTarget)) return
          setSent(false)
          setOpen(true)
          onWrite()
        }}
      >
        <Icon size={14} aria-hidden="true" />
        {review.isAdmin ? t('correctStep') : t('reportMistake')}
      </button>
      <span className="muted small" role="status">
        {sent && t('reportSent')}
      </span>
      {prompt}
    </div>
  )
}

/** A form that opens in place: the keyboard starts in its first field, and Escape closes it. */
function useOpenForm<T extends HTMLElement>(
  onClose: () => void,
): {
  first: RefObject<T | null>
  onKeyDown: (e: KeyboardEvent) => void
} {
  const first = useRef<T>(null)
  useLayoutEffect(() => first.current?.focus(), [])
  return {
    first,
    onKeyDown: (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    },
  }
}

function ReportForm({
  anatomy,
  index,
  onClose,
  onSent,
}: {
  anatomy: Anatomy
  index: number
  onClose: () => void
  onSent: () => void
}) {
  const { t } = useI18n()
  const id = useId()
  const { first, onKeyDown } = useOpenForm<HTMLTextAreaElement>(onClose)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const { failed, attempt } = useAttempt()
  const send = () =>
    attempt(() => {
      setBusy(true)
      return post('/api/anatomy/reports', { ref: anatomy.ref, step: index, body })
        .finally(() => setBusy(false))
        .then(onSent)
    })
  return (
    <form
      className="an-step-review"
      onKeyDown={onKeyDown}
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
    >
      <label htmlFor={id}>{t('reportWhat')}</label>
      <textarea
        id={id}
        ref={first}
        value={body}
        rows={3}
        maxLength={2000}
        dir="auto"
        placeholder={t('reportPlaceholder')}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="notice-actions">
        <button type="submit" className="btn" disabled={busy || !body.trim()}>
          {t('send')}
        </button>
        <button type="button" className="btn secondary" onClick={onClose}>
          {t('cancel')}
        </button>
      </div>
      {failed && <ErrorNotice lead={t('reportFailed')} error={failed.error} onRetry={send} />}
    </form>
  )
}

const FIELDS = ['kind', 'who', 'title', 'gloss'] as const
type Field = (typeof FIELDS)[number]

function CorrectForm({
  anatomy,
  index,
  step,
  onClose,
  onChanged,
}: {
  anatomy: Anatomy
  index: number
  step: Step
  onClose: () => void
  onChanged: () => void
}) {
  const { t } = useI18n()
  const { first, onKeyDown } = useOpenForm<HTMLInputElement>(onClose)
  const [draft, setDraft] = useState<Record<Field, string>>({
    kind: step.kind,
    who: step.who,
    title: step.title,
    gloss: step.gloss,
  })
  const [busy, setBusy] = useState(false)
  const { failed, attempt } = useAttempt()
  const changed = FIELDS.filter((f) => draft[f].trim() !== step[f])
  const save = async () => {
    setBusy(true)
    let saved = 0
    try {
      // one at a time: each is a correction of its own in the log
      for (const field of changed) {
        await put<AnatomyResponse>('/api/anatomy/steps', {
          ref: anatomy.ref,
          step: index,
          field,
          value: draft[field].trim(),
        })
        saved += 1
      }
      onClose()
    } finally {
      setBusy(false)
      if (saved) onChanged() // also when a later one failed: what was saved is shown
    }
  }
  const edit = (f: Field) => ({
    value: draft[f],
    dir: 'auto' as const,
    required: true,
    maxLength: 2000,
    onChange: (e: { target: { value: string } }) => setDraft({ ...draft, [f]: e.target.value }),
  })
  return (
    <form
      className="an-step-review an-correct"
      onKeyDown={onKeyDown}
      onSubmit={(e) => {
        e.preventDefault()
        attempt(save)
      }}
    >
      {FIELDS.map((f) => (
        <label key={f}>
          <span>{t(`field_${f}`)}</span>
          {f === 'gloss' ? (
            <textarea rows={4} {...edit(f)} />
          ) : (
            <input ref={f === 'kind' ? first : undefined} {...edit(f)} />
          )}
        </label>
      ))}
      <div className="notice-actions">
        <button
          type="submit"
          className="btn"
          disabled={busy || !changed.length || changed.some((f) => !draft[f].trim())}
        >
          {t('save')}
        </button>
        <button type="button" className="btn secondary" onClick={onClose}>
          {t('cancel')}
        </button>
      </div>
      {failed && (
        <ErrorNotice lead={t('changeFailed')} error={failed.error} onRetry={() => attempt(save)} />
      )}
    </form>
  )
}
