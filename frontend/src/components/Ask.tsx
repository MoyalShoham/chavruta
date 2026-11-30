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
  X,
} from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, ApiError, post } from '../api'
import { useI18n } from '../i18n'
import type { Answer, Conversation, ConversationMessage, ConversationSummary } from '../types'
import { BrandMark } from '../ui'
import { AnswerView } from './AnswerView'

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
    'Write me a Python function that sorts a list.',
  ],
}

interface Props {
  anchorRef: string | null
  onLeaveChavruta: () => void
}

export function Ask({ anchorRef, onLeaveChavruta }: Props) {
  const { t, lang } = useI18n()
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState<ConversationMessage[]>([])
  const [conversationId, setConversationId] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<ConversationSummary[]>([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const bottom = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const mode = anchorRef ? 'chavruta' : 'ask'

  const loadHistory = () =>
    api<ConversationSummary[]>('/api/conversations')
      .then(setHistory)
      .catch(() => undefined)

  useEffect(() => {
    setMessages([])
    setConversationId(null)
    void loadHistory()
  }, [anchorRef])

  // A block, not an expression: newer Chrome returns a Promise from scrollIntoView, and React
  // treats whatever an effect returns as its clean-up (the app went blank after signing in).
  useEffect(() => {
    if (messages.length) void bottom.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' })
  }, [messages, busy])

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
    setError(null)
    setMessages((m) => [...m, { role: 'user', text: q, answer: null }])
    setQuestion('')
    try {
      const answer = await post<Answer>('/api/ask', {
        question: q,
        conversation_id: conversationId,
        mode,
        anchor_ref: anchorRef,
      })
      setConversationId(answer.conversation_id ?? null)
      setMessages((m) => [...m, { role: 'assistant', text: '', answer }])
      void loadHistory()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function open(id: number) {
    const c = await api<Conversation>(`/api/conversations/${id}`)
    setConversationId(c.id)
    setMessages(c.messages)
    setHistoryOpen(false)
  }

  const fresh = () => {
    setMessages([])
    setConversationId(null)
    setError(null)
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
        <button type="button" className="btn soft block" onClick={fresh}>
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
                className={c.id === conversationId ? 'current' : undefined}
                onClick={() => void open(c.id)}
                dir="auto"
              >
                {c.mode === 'chavruta' ? (
                  <BookOpenText size={15} aria-hidden="true" />
                ) : (
                  <MessageSquare size={15} aria-hidden="true" />
                )}
                <span>{c.title}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <section className={empty && !anchorRef ? 'thread empty-thread' : 'thread'}>
        {anchorRef && (
          <div className="chavruta-banner">
            <BookOpenText size={18} aria-hidden="true" />
            <span>
              {t('chavrutaOn')}
              <bdi>{anchorRef}</bdi>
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
        {empty && !anchorRef && (
          <div className="hero">
            <span className="hero-mark">
              <BrandMark size={38} />
            </span>
            <h1>{t('greeting')}</h1>
            <p>{t('greetingSub')}</p>
          </div>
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
                {m.answer ? <AnswerView answer={m.answer} /> : <p dir="auto">{m.text}</p>}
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
        {error && (
          <div className="notice notice-error" role="alert">
            {error}
          </div>
        )}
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
          <p className="hint">{t('enterHint')}</p>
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
