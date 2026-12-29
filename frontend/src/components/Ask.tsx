import {
  ArrowUp,
  BadgeCheck,
  BookOpenText,
  History,
  Lightbulb,
  MessageSquare,
  Plus,
  Quote,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { api, ApiError, del, newRequestId, post } from '../api'
import { useAccount } from '../account'
import { explain, useAttempt } from '../errors'
import { useI18n } from '../i18n'
import type { Answer, Conversation, ConversationMessage, ConversationSummary } from '../types'
import { BrandMark } from '../ui'
import { AnswerView } from './AnswerView'
import { ErrorNotice } from './ErrorNotice'
import { ModelNotice, QuotaLine } from './Plan'
import { Ways } from './Ways'

/** Deletes a conversation from the list, once they said they are sure: it cannot be brought back. */
function RemoveConversation({
  title,
  disabled,
  onRemove,
}: {
  title: string
  disabled: boolean
  onRemove: () => Promise<void>
}) {
  const { t } = useI18n()
  const [asking, setAsking] = useState(false)
  const bin = useRef<HTMLButtonElement>(null)
  const { failed, attempt } = useAttempt()
  return (
    <>
      <button
        ref={bin}
        type="button"
        className="icon-btn"
        aria-label={`${t('deleteConversation')}: ${title}`}
        title={t('deleteConversation')}
        aria-expanded={asking}
        disabled={disabled}
        onClick={() => setAsking(!asking)}
      >
        <Trash2 size={15} aria-hidden="true" />
      </button>
      {asking && (
        <div className="sure" role="group" aria-label={t('deleteConversation')}>
          <p role="status">{t('deleteConversationSure')}</p>
          <button type="button" className="btn danger" onClick={() => attempt(onRemove)}>
            {t('delete')}
          </button>
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              setAsking(false)
              bin.current?.focus()
            }}
          >
            {t('cancel')}
          </button>
          {failed && <ErrorNotice error={failed.error} onRetry={failed.again} />}
        </div>
      )}
    </>
  )
}

/** Questions from the dev split, which have recorded answers: they work without an API key. */
export const SAMPLES = {
  he: [
    'מאימתי קורין את שמע בערבית?',
    'מה הם ייסורים של אהבה?',
    'אני חולה ומתקשה לעמוד, האם אפשר להתפלל שמונה עשרה בישיבה?',
  ],
  en: [
    "Where in the Torah is the verse 'Hear, O Israel, the Lord is our God, the Lord is one'?",
    'Who says one must pray eighteen blessings every day, and who allows an abbreviated version?',
    'May the Shema be recited in any language?',
  ],
}

/** Ways to open a chavruta on a passage: the partner asks, the learner answers. */
const STARTERS = {
  he: [
    'בואי נתחיל: שאלי אותי שאלה על הקטע',
    'מה הקושי המרכזי בקטע הזה?',
    'הסבירי לי בקצרה, ואז תבחני אותי',
  ],
  en: [
    'Let’s begin: ask me a question on the passage',
    'What is the main difficulty in this passage?',
    'Explain it briefly, then test me',
  ],
}

interface Props {
  anchorRef: string | null
  /** the passage as the learner reads its name: "ברכות ל״ז ע״ב, שורה 5" */
  anchorLabel?: string | null
  onLeaveChavruta: () => void
  /** open a daf on the Text screen */
  onOpen?: (ref: string, at?: number, play?: boolean) => void
}

export function Ask({ anchorRef, anchorLabel, onLeaveChavruta, onOpen }: Props) {
  const { t, lang } = useI18n()
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState<ConversationMessage[]>([])
  const [conversationId, setConversationId] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  // a question that got no answer: it is still the last message, and the next one takes its place
  const [failed, setFailed] = useState<{ error: unknown; question: string; id: string } | null>(
    null,
  )
  const opening = useAttempt()
  const { refresh, session } = useAccount()
  const [history, setHistory] = useState<ConversationSummary[]>([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const bottom = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const start = useRef<HTMLButtonElement>(null)
  const mode = anchorRef ? 'chavruta' : 'ask'

  const loadHistory = () =>
    api<ConversationSummary[]>('/api/conversations')
      .then(setHistory)
      .catch(() => undefined)

  // before the screen is there to press: a question sent at once must not be cleared away after it
  useLayoutEffect(() => {
    setMessages([])
    setConversationId(null)
    setFailed(null)
    void loadHistory()
  }, [anchorRef])

  // the list could not be read while they were signed out
  const readIn = useRef(session)
  useEffect(() => {
    if (readIn.current !== session) void loadHistory()
    readIn.current = session
  }, [session])

  // A block, not an expression: newer Chrome returns a Promise from scrollIntoView, and React
  // treats whatever an effect returns as its clean-up (the app went blank after signing in).
  useEffect(() => {
    if (messages.length) void bottom.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' })
  }, [messages, busy, failed])

  // The box grows with the question, up to the height the stylesheet allows.
  useEffect(() => {
    const el = input.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [question])

  async function send(text: string) {
    const q = text.trim()
    if (!q || busy) return
    setBusy(true)
    setFailed(null)
    const unanswered = failed ? 1 : 0
    // the same question again: if the first one was answered, its answer comes, and is counted once
    const id = failed?.question === q ? failed.id : newRequestId()
    setMessages((m) => [
      ...m.slice(0, m.length - unanswered),
      { role: 'user', text: q, answer: null },
    ])
    setQuestion('')
    try {
      const answer = await post<Answer>('/api/ask', {
        question: q,
        conversation_id: conversationId,
        mode,
        anchor_ref: anchorRef,
        request_id: id,
      })
      setConversationId(answer.conversation_id ?? null)
      setMessages((m) => [...m, { role: 'assistant', text: '', answer }])
      void loadHistory()
    } catch (e) {
      setFailed({ error: e, question: q, id })
      if (explain(e).edit) setQuestion((now) => now || q)
    } finally {
      setBusy(false)
      refresh() // the free questions left
    }
  }

  async function open(id: number) {
    const c = await api<Conversation>(`/api/conversations/${id}`)
    setConversationId(c.id)
    setMessages(c.messages)
    setFailed(null)
    setHistoryOpen(false)
  }

  async function remove(id: number) {
    try {
      await del(`/api/conversations/${id}`)
    } catch (e) {
      // there is no such conversation: it was deleted before, and that answer was lost on the way
      if (!(e instanceof ApiError && e.status === 404)) throw e
    }
    setHistory((h) => h.filter((c) => c.id !== id))
    start.current?.focus() // the button they pressed is gone
    if (id === conversationId) {
      setMessages([])
      setConversationId(null)
      setFailed(null)
    }
  }

  const fresh = () => {
    setMessages([])
    setConversationId(null)
    setFailed(null)
    setHistoryOpen(false)
    input.current?.focus()
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void send(question)
  }

  const empty = messages.length === 0 && !busy

  return (
    <div className="ask-layout">
      <aside className={historyOpen ? 'history open' : 'history'}>
        <button
          type="button"
          className="btn secondary history-toggle"
          aria-expanded={historyOpen}
          onClick={() => setHistoryOpen((o) => !o)}
        >
          <History size={16} aria-hidden="true" />
          {t('conversations')} ({history.length})
        </button>
        <button ref={start} type="button" className="btn soft block" onClick={fresh}>
          <Plus size={16} aria-hidden="true" />
          {t('newConversation')}
        </button>
        <h3>{t('history')}</h3>
        {history.length === 0 && <p className="muted">{t('noHistory')}</p>}
        <ul>
          {history.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className={c.id === conversationId ? 'entry current' : 'entry'}
                onClick={() => opening.attempt(() => open(c.id))}
                dir="auto"
              >
                {c.mode === 'chavruta' ? (
                  <BookOpenText size={15} aria-hidden="true" />
                ) : c.mode === 'explain' ? (
                  <Lightbulb size={15} aria-hidden="true" />
                ) : (
                  <MessageSquare size={15} aria-hidden="true" />
                )}
                <span>{c.title}</span>
              </button>
              <RemoveConversation
                title={c.title}
                disabled={busy && c.id === conversationId}
                onRemove={() => remove(c.id)}
              />
            </li>
          ))}
        </ul>
        {opening.failed && (
          <ErrorNotice error={opening.failed.error} onRetry={opening.failed.again} />
        )}
      </aside>
      <section className={empty && !anchorRef ? 'thread empty-thread' : 'thread'}>
        {anchorRef && (
          <div className="chavruta-banner">
            <BookOpenText size={18} aria-hidden="true" />
            <span>
              {t('chavrutaOn')}
              <bdi>{anchorLabel ?? anchorRef}</bdi>
            </span>
            <button
              type="button"
              className="icon-btn"
              onClick={onLeaveChavruta}
              aria-label={t('cancel')}
            >
              <X size={16} />
            </button>
          </div>
        )}
        {empty && anchorRef && (
          <div className="chavruta-start">
            <p>{t('chavrutaLead')}</p>
            <div className="starters">
              {STARTERS[lang].map((s) => (
                <button
                  key={s}
                  type="button"
                  className="sample"
                  onClick={() => void send(s)}
                  dir="auto"
                >
                  <MessageSquare size={17} aria-hidden="true" />
                  <span>{s}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {empty && !anchorRef && (
          <div className="hero">
            <span className="hero-mark">
              <BrandMark size={38} />
            </span>
            <h1>{t('greeting')}</h1>
            <p>{t('greetingSub')}</p>
          </div>
        )}
        {empty && !anchorRef && onOpen && (
          <Ways onAsk={() => input.current?.focus()} onOpen={onOpen} />
        )}
        {messages.map((m, i) =>
          m.role === 'user' ? (
            <div key={i} className="msg-user" dir="auto">
              {m.text}
            </div>
          ) : (
            <div key={i} className="msg-assistant">
              <span className="avatar" aria-hidden="true">
                <BrandMark size={20} />
              </span>
              <div>
                <div className="who">{t('appName')}</div>
                {m.answer ? (
                  <AnswerView answer={m.answer} idPrefix={`m${i}-`} />
                ) : (
                  <p dir="auto">{m.text}</p>
                )}
              </div>
            </div>
          ),
        )}
        {busy && (
          <div className="msg-assistant" aria-live="polite">
            <span className="avatar" aria-hidden="true">
              <BrandMark size={20} />
            </span>
            <div>
              <div className="thinking">
                <span className="dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                {t('thinking')}
              </div>
              <div className="skeleton" aria-hidden="true">
                <i />
                <i />
                <i />
              </div>
            </div>
          </div>
        )}
        {failed && <ModelNotice error={failed.error} onRetry={() => void send(failed.question)} />}
        <div ref={bottom} />
        <div className="composer">
          <form className="ask-form" onSubmit={submit}>
            <textarea
              ref={input}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={t('questionPlaceholder')}
              dir="auto"
              rows={1}
              maxLength={2000}
              aria-label={t('question')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void send(question)
                }
              }}
            />
            <button type="submit" disabled={busy || !question.trim()} aria-label={t('send')}>
              <ArrowUp size={20} aria-hidden="true" />
            </button>
          </form>
          <p className="hint ai-line">{t('aiCanErr')}</p>
          <p className="hint">{t('enterHint')}</p>
          <QuotaLine />
        </div>
        {empty && !anchorRef && (
          <>
            <div className="samples">
              <h3>{t('samples')}</h3>
              {SAMPLES[lang].map((s) => (
                <button
                  key={s}
                  type="button"
                  className="sample"
                  onClick={() => void send(s)}
                  dir="auto"
                >
                  <Lightbulb size={17} aria-hidden="true" />
                  <span>{s}</span>
                </button>
              ))}
            </div>
            <div className="trust">
              <span>
                <Quote size={15} aria-hidden="true" />
                {t('trustCited')}
              </span>
              <span>
                <BadgeCheck size={15} aria-hidden="true" />
                {t('trustOpen')}
              </span>
              <span>
                <ShieldCheck size={15} aria-hidden="true" />
                {t('trustNotPosek')}
              </span>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
