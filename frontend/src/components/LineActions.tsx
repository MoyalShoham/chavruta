import { ChevronDown, Lightbulb, Sparkles } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useAccount, useForget } from '../account'
import { api, ApiError, newRequestId, post } from '../api'
import { explain, isReason } from '../errors'
import { useI18n } from '../i18n'
import type { Answer, Conversation } from '../types'
import { AnswerView } from './AnswerView'
import { useNeedsAccount, type Stops } from './Guest'
import { ModelNotice, QuotaLine, Upgrade } from './Plan'

interface Props {
  refName: string
  /** the line as the learner names it: "ברכות ל״ז ע״ב, שורה 5" */
  label: string
  /** a line of the Gemara, with Rashi and Tosafot; else a passage of another book */
  gemara: boolean
  /** the conversation that holds an explanation this learner already has */
  saved?: number | undefined
  /** what else can be done with the line, behind "more" on a phone */
  children: (stops: Stops) => ReactNode
}

/**
 * What a learner can do with one line. Explaining it is first, and opens under the line. It is a
 * question to the model like any other, so a free account sees what it costs before it is asked,
 * and an explanation it already has opens again without asking. A guest sees the same buttons, and
 * each says what it takes.
 */
export function LineActions({ refName, label, gemara, saved, children }: Props) {
  const { t } = useI18n()
  const { user, refresh } = useAccount()
  const { need, stops, prompt } = useNeedsAccount()
  const [view, setView] = useState<'closed' | 'cost' | 'open'>('closed')
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [failed, setFailed] = useState<{ error: unknown; again: () => void } | null>(null)
  const [more, setMore] = useState(false)
  const panel = useId()
  const others = useId()
  const usage = user?.usage
  const opener = useRef<HTMLButtonElement>(null)
  // an answer that comes after the one who asked has left is not shown to whoever is here now
  const turn = useRef(0)

  const show = (read: () => Promise<Answer>) => {
    const mine = ++turn.current
    const here = (then: () => void) => mine === turn.current && then()
    // the button that led here goes away: the keyboard stays with the line
    opener.current?.focus({ preventScroll: true })
    setView('open')
    setBusy(true)
    setFailed(null)
    read()
      .then((a) => here(() => setAnswer(a)))
      .catch((error: unknown) => here(() => setFailed({ error, again: () => show(read) })))
      .finally(() => here(() => setBusy(false)))
  }

  const kept = async (id: number) => {
    const c = await api<Conversation>(`/api/conversations/${id}`)
    const found = c.messages.find((m) => m.answer?.status === 'answered')?.answer
    if (!found) throw new ApiError(404, 'no answer in that conversation', null, 'not_found')
    return found
  }

  /** "Try again" sends this very question once more, with no word on its cost: the first may have been
   * answered with nobody there to read it. The server then gives that answer, and counts it once. */
  const ask = () => {
    const question = {
      question: `${label}: ${t(gemara ? 'explainLineQuestion' : 'explainPassageQuestion')}`,
      mode: 'explain',
      anchor_ref: refName,
      request_id: newRequestId(),
    }
    show(async () => {
      let signedOut = false
      try {
        return await post<Answer>('/api/ask', question)
      } catch (e) {
        signedOut = isReason(e, 'sign_in')
        throw e
      } finally {
        // the free questions left; not after the session ended, so the line stays on the screen
        if (!signedOut) refresh()
      }
    })
  }

  const problem = failed && explain(failed.error)
  /** closed and opened, a question that can still get its answer is where it was, not at its cost */
  const goesOn = !!problem && !!(problem.retry || problem.signIn)

  const start = () => {
    if (answer || busy) setView('open')
    else if (saved !== undefined) show(() => kept(saved))
    else if (goesOn) setView('open')
    else if (usage) {
      refresh()
      setFailed(null)
      setView('cost')
    } else ask()
  }

  // what they had explained is read a moment after they sign in: it opens, and costs nothing
  useEffect(() => {
    if (view === 'cost' && saved !== undefined) show(() => kept(saved))
  }, [saved])

  useForget(() => {
    turn.current += 1
    setView('closed')
    setBusy(false)
    setAnswer(null)
    setFailed(null)
  })

  return (
    <>
      <div id={panel} aria-live="polite">
        {view === 'cost' && usage && usage.left <= 0 && <Upgrade reason="quota" />}
        {view === 'cost' && usage && usage.left > 0 && (
          <div className="explained">
            <p>{t('explainCost')}</p>
            <QuotaLine />
            <div className="notice-actions">
              <button type="button" className="btn" onClick={ask}>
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
        {view === 'open' && busy && (
          <div className="explained">
            <p className="muted small">{t('explaining')}</p>
          </div>
        )}
        {view === 'open' && !busy && failed && (
          <ModelNotice error={failed.error} onRetry={failed.again} />
        )}
        {view === 'open' && answer && (
          <div className="explained">
            <p className="muted small explain-by">
              <Sparkles size={13} aria-hidden="true" />
              {t('explainBy')}
            </p>
            <AnswerView answer={answer} idPrefix={panel} compact />
          </div>
        )}
      </div>
      {prompt}
      <div className="segment-actions">
        <button
          ref={opener}
          type="button"
          className="ghost explain-btn"
          aria-expanded={view !== 'closed' || need === 'explain'}
          aria-controls={panel}
          onClick={(e) => {
            if (stops('explain', e.currentTarget)) return
            if (view === 'closed') start()
            else setView('closed')
          }}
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
          {children(stops)}
        </div>
      </div>
    </>
  )
}
