import { ChevronDown, Lightbulb, Sparkles } from 'lucide-react'
import { useId, useRef, useState, type ReactNode } from 'react'
import { useAccount } from '../account'
import { api, post } from '../api'
import { useI18n } from '../i18n'
import type { Answer, Conversation } from '../types'
import { AnswerView } from './AnswerView'
import { problemOf, ProblemNotice, QuotaLine, Upgrade, type Problem } from './Plan'

interface Props {
  refName: string
  /** the line as the learner names it: "ברכות ל״ז ע״ב, שורה 5" */
  label: string
  /** a line of the Gemara, with Rashi and Tosafot; else a passage of another book */
  gemara: boolean
  /** the conversation that holds an explanation this learner already has */
  saved?: number | undefined
  /** what else can be done with the line, behind "more" on a phone */
  children: ReactNode
}

/**
 * What a learner can do with one line. Explaining it is first, and opens under the line. It is a
 * question to the model like any other, so a free account sees what it costs before it is asked,
 * and an explanation it already has opens again without asking.
 */
export function LineActions({ refName, label, gemara, saved, children }: Props) {
  const { t } = useI18n()
  const { user, refresh } = useAccount()
  const [view, setView] = useState<'closed' | 'cost' | 'open'>('closed')
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [more, setMore] = useState(false)
  const panel = useId()
  const others = useId()
  const usage = user?.usage
  // the choice of the cost goes away once made: the keyboard goes back to the line's button
  const opener = useRef<HTMLButtonElement>(null)

  const last = useRef<() => Promise<Answer | null>>(null)
  const show = (read: () => Promise<Answer | null>) => {
    last.current = read
    setView('open')
    setBusy(true)
    setProblem(null)
    read()
      .then((a) => (a ? setAnswer(a) : setProblem({ text: t('explainFailed') })))
      // also with no answer at all, as when the connection drops
      .catch((e: unknown) => setProblem(problemOf(e, t, t('explainFailed'))))
      .finally(() => setBusy(false))
  }

  const ask = () =>
    show(
      () =>
        post<Answer>('/api/ask', {
          question: `${label}: ${t(gemara ? 'explainLineQuestion' : 'explainPassageQuestion')}`,
          mode: 'explain',
          anchor_ref: refName,
        }).finally(refresh), // the free questions left
    )

  const openSaved = (id: number) =>
    show(() =>
      api<Conversation>(`/api/conversations/${id}`).then(
        (c) => c.messages.find((m) => m.answer?.status === 'answered')?.answer ?? null,
      ),
    )

  // The same request once more, with no word on its cost: the first may have reached the server and
  // been answered with nobody there to read it, and then this one gets that answer and is not counted.
  const again = () => last.current && show(last.current)

  const start = () => {
    if (answer || busy || (problem && problem !== 'plan')) setView('open')
    else if (saved !== undefined) openSaved(saved)
    else if (usage) {
      refresh()
      setProblem(null)
      setView('cost')
    } else ask()
  }

  return (
    <>
      <div id={panel} aria-live="polite">
        {view === 'cost' && usage && usage.left <= 0 && <Upgrade reason="quota" />}
        {view === 'cost' && usage && usage.left > 0 && (
          <div className="explained explain-cost">
            <p>{t('explainCost')}</p>
            <QuotaLine />
            <div className="explain-choice">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  opener.current?.focus()
                  ask()
                }}
              >
                {t('explainGo')}
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={() => {
                  opener.current?.focus()
                  setView('closed')
                }}
              >
                {t('cancel')}
              </button>
            </div>
          </div>
        )}
        {view === 'open' && (
          <div className="explained">
            {busy && <p className="muted small">{t('explaining')}</p>}
            {!busy && problem && (
              <>
                <ProblemNotice problem={problem} />
                {problem !== 'plan' && (
                  <button type="button" className="btn secondary" onClick={again}>
                    {t('tryAgain')}
                  </button>
                )}
              </>
            )}
            {answer && (
              <>
                <p className="muted small explain-by">
                  <Sparkles size={13} aria-hidden="true" />
                  {t('explainBy')}
                </p>
                <AnswerView answer={answer} idPrefix={panel} compact />
              </>
            )}
          </div>
        )}
      </div>
      <div className="segment-actions">
        <button
          ref={opener}
          type="button"
          className="ghost explain-btn"
          aria-expanded={view !== 'closed'}
          aria-controls={panel}
          onClick={() => (view === 'closed' ? start() : setView('closed'))}
        >
          <Lightbulb size={16} aria-hidden="true" />
          {t(gemara ? 'explainLine' : 'explainPassage')}{' '}
          <span className="sr-only">{refName.split(':').slice(-1)[0]}</span>
          {(answer?.status === 'answered' || saved !== undefined) && (
            <span className="tag">{t('explainKept')}</span>
          )}
        </button>
        <button
          type="button"
          className="ghost more-btn"
          aria-expanded={more}
          aria-controls={others}
          onClick={() => setMore(!more)}
        >
          {t('more')}
          <ChevronDown size={15} className="chev" aria-hidden="true" />
        </button>
        <div id={others} className={more ? 'more-actions open' : 'more-actions'}>
          {children}
        </div>
      </div>
    </>
  )
}
