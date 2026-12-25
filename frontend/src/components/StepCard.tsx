import { Check, Layers } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { Personal, useForget } from '../account'
import { BACK_MAX, cardOf, FRONT_MAX, stepRef } from '../anatomy/card'
import type { Anatomy, Step } from '../anatomy/types'
import { del, post } from '../api'
import { isReason, useAttempt } from '../errors'
import { useI18n } from '../i18n'
import type { Card, SavedStep } from '../types'
import { ErrorNotice } from './ErrorNotice'
import { useNeedsAccount } from './Guest'

/**
 * Keeps a step of the anatomy for review: a card in the step's own words, which the learner can change
 * before it is saved. A step that is kept says so, and can be let go of in the same place.
 */
export function StepCard({
  anatomy,
  index,
  step,
  saved,
  onChange,
  onStale,
  onUse,
}: {
  anatomy: Anatomy
  index: number
  step: Step
  saved: SavedStep[]
  onChange: (now: SavedStep[]) => void
  /** it was saved somewhere else: what is known here is not up to date */
  onStale: () => void
  /** the learner turned to the card: a sugya that plays stops here */
  onUse: () => void
}) {
  const { t } = useI18n()
  const [form, setForm] = useState<{ front: string; back: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const { failed, attempt, reset } = useAttempt()
  const { need, stops, prompt } = useNeedsAccount()
  const opener = useRef<HTMLButtonElement>(null)
  const front = useRef<HTMLTextAreaElement>(null)
  const says = useRef<HTMLParagraphElement>(null)
  const ref = stepRef(anatomy, step)
  const kept = saved.find((x) => x.step === index && x.ref === ref)
  useForget(() => {
    setForm(null)
    reset()
  })

  // the button that was pressed gives way to something else, which takes the focus
  const state = kept ? 'kept' : form ? 'open' : 'closed'
  const moved = useRef(false)
  useLayoutEffect(() => {
    if (!moved.current) return
    moved.current = false
    const next = { kept: says, open: front, closed: opener }[state]
    next.current?.focus({ preventScroll: state !== 'open' })
  }, [state])

  const run = (what: () => Promise<void>) => {
    if (busy) return
    onUse()
    attempt(() => {
      setBusy(true)
      return what().finally(() => setBusy(false))
    })
  }
  const save = () =>
    run(async () => {
      if (!form) return
      try {
        const card = await post<Card>('/api/cards', { ref, step: index, ...form })
        moved.current = true
        setForm(null)
        onChange([...saved, { id: card.id, ref, step: index }])
      } catch (e) {
        if (isReason(e, 'step_saved')) onStale()
        throw e
      }
    })
  const remove = () =>
    run(async () => {
      if (!kept) return
      await del(`/api/cards/${kept.id}`)
      moved.current = true
      onChange(saved.filter((x) => x.id !== kept.id))
    })
  const error = failed && <ErrorNotice error={failed.error} onRetry={failed.again} />

  if (kept)
    return (
      <Personal>
        <div className="step-card">
          <p ref={says} className="step-kept" tabIndex={-1}>
            <Check size={16} aria-hidden="true" />
            <span>{t('stepSaved')}</span>
          </p>
          <button type="button" className="ghost" disabled={busy} onClick={remove}>
            {t('removeSaved')}
          </button>
          {error}
        </div>
      </Personal>
    )
  if (form)
    return (
      <Personal>
        <form
          className="step-card step-card-form"
          aria-label={t('saveStep')}
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <label>
            {t('question')}
            <textarea
              ref={front}
              value={form.front}
              rows={3}
              maxLength={FRONT_MAX}
              dir="auto"
              onChange={(e) => setForm({ ...form, front: e.target.value })}
            />
          </label>
          <label>
            {t('answer')}
            <textarea
              value={form.back}
              rows={5}
              maxLength={BACK_MAX}
              dir="auto"
              onChange={(e) => setForm({ ...form, back: e.target.value })}
            />
          </label>
          {anatomy.review?.status === 'draft' && (
            <p className="muted small">{t('cardFromDraft')}</p>
          )}
          <div className="note-actions">
            <button
              type="submit"
              className="btn"
              disabled={busy || !form.front.trim() || !form.back.trim()}
            >
              {t('save')}
            </button>
            <button
              type="button"
              className="btn secondary"
              onClick={() => {
                moved.current = true
                reset()
                setForm(null)
              }}
            >
              {t('cancel')}
            </button>
          </div>
          {error}
        </form>
      </Personal>
    )
  return (
    <div className="step-card">
      <button
        ref={opener}
        type="button"
        className="btn soft"
        aria-expanded={need !== null}
        onClick={(e) => {
          onUse()
          if (stops('cards', e.currentTarget)) return
          moved.current = true
          reset()
          setForm(cardOf(anatomy, step))
        }}
      >
        <Layers size={16} aria-hidden="true" />
        {t('saveStep')}
      </button>
      {error}
      {prompt}
    </div>
  )
}
