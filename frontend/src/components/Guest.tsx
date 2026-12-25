import { LockKeyhole, LogIn, NotebookPen } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { useAccount } from '../account'
import { useI18n, type Key } from '../i18n'
import { BrandMark, EmptyState } from '../ui'
import { Ways } from './Ways'

const NEEDS = {
  ask: 'needAsk',
  chavruta: 'needChavruta',
  explain: 'needExplain',
  note: 'needNote',
  cards: 'needCards',
  anatomy: 'needAnatomy',
  report: 'needReport',
  study: 'needStudy',
  notes: 'needNotes',
  library: 'needLibrary',
} satisfies Record<string, Key>

export type Need = keyof typeof NEEDS

/** Said in place, where a guest reaches something that takes an account: why, and one button. The
 * sign-in opens over the screen, so the guest is back at the same daf, step and line after it. */
export function NeedsAccount({
  need,
  focus = false,
  onClose,
}: {
  need: Need
  /** it answers a press of a button, so the focus moves to it */
  focus?: boolean
  onClose?: () => void
}) {
  const { t } = useI18n()
  const { signIn, canSignUp, needsCode, billing } = useAccount()
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (focus) button.current?.focus()
  }, [focus, need])
  return (
    <div className="notice needs-account">
      <LogIn size={18} className="flip-rtl" aria-hidden="true" />
      <div className="notice-body">
        <p id={id}>
          {t(NEEDS[need])}
          {need === 'anatomy' && billing ? ` ${t('anatomyForSubscribers')}` : ''}
        </p>
        <p className="muted small">
          {t('backHere')}
          {canSignUp && needsCode ? ` ${t('byInvitation')}` : ''}
        </p>
        <div className="notice-actions">
          <button
            ref={button}
            type="button"
            className="btn"
            aria-describedby={id}
            onClick={() => signIn?.()}
          >
            {t(canSignUp ? 'signInOrUp' : 'signIn')}
          </button>
          {onClose && (
            <button type="button" className="btn secondary" onClick={onClose}>
              {t('cancel')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/** Answers a guest's press of a button that takes an account: true when that is what it was. */
export type Stops = (need: Need, button: HTMLElement) => boolean

/** For buttons that take an account. `stops` answers a guest's press in place, with what it takes;
 * when that is closed, or they signed in, the focus is back on the button they pressed. For someone
 * whose session ended the sign-in opens, since what the button does would be hidden (Personal). */
export function useNeedsAccount() {
  const { guest, away, signIn } = useAccount()
  const [need, setNeed] = useState<Need | null>(null)
  const pressed = useRef<HTMLElement | null>(null)
  const close = () => {
    setNeed(null)
    pressed.current?.focus({ preventScroll: true })
  }
  useLayoutEffect(() => {
    if (!guest && need) close()
  }, [guest])
  const stops: Stops = (kind, button) => {
    if (away) signIn?.()
    if (!guest) return !!away
    pressed.current = button
    setNeed(need === kind ? null : kind)
    return true
  }
  return {
    need: guest ? need : null,
    stops,
    /** what it was about is not on the screen any more */
    clear: () => setNeed(null),
    prompt: guest && need && <NeedsAccount need={need} focus onClose={close} />,
  }
}

/** The first screen for someone with no account: what this is, a sugya that is ready to see, and the
 * sign-in below it. */
export function GuestHome({
  onOpen,
}: {
  onOpen: (ref: string, at?: number, play?: boolean) => void
}) {
  const { t } = useI18n()
  const { signIn, canSignUp, needsCode } = useAccount()
  const { stops, prompt } = useNeedsAccount()
  return (
    <section className="thread empty-thread guest-home">
      <div className="hero">
        <span className="hero-mark">
          <BrandMark size={38} />
        </span>
        <h1>{t('guestTitle')}</h1>
        <p>{t('guestLead')}</p>
        <p>
          <strong>{t('guestFree')}</strong>
        </p>
      </div>
      <Ways machineFirst onOpen={onOpen} onAsk={(button) => stops('ask', button)} />
      {prompt || (
        <div className="guest-account">
          <p>
            {t('withAccount')}
            {canSignUp && needsCode ? ` ${t('byInvitation')}` : ''}
          </p>
          <button type="button" className="btn secondary" onClick={() => signIn?.()}>
            {t(canSignUp ? 'signInOrUp' : 'signIn')}
          </button>
        </div>
      )}
    </section>
  )
}

/** In place of a screen that is all someone's own, once their session has ended. */
export function SignedOut() {
  const { t } = useI18n()
  const { signIn } = useAccount()
  return (
    <div className="guest-screen signed-out" role="status">
      <EmptyState icon={<LockKeyhole size={24} />} title={t('sessionEnded')}>
        {t('hiddenTillBack')}
      </EmptyState>
      <button type="button" className="btn" onClick={() => signIn?.()}>
        {t('signIn')}
      </button>
    </div>
  )
}

export function GuestNotes() {
  const { t } = useI18n()
  return (
    <div className="guest-screen">
      <EmptyState icon={<NotebookPen size={24} />} title={t('notes')}>
        {t('notesHint')}
      </EmptyState>
      <NeedsAccount need="notes" />
    </div>
  )
}
