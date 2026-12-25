import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AccountContext } from '../account'
import { SugyaView } from '../components/SugyaView'
import { I18nProvider } from '../i18n'
import type { Answer, Conversation, Shas, Sugya, User } from '../types'
import daf from './anatomy-daf.json'

const LINES = (daf as Record<string, { lines: Record<string, string> }>)['Bava Metzia 94a']!.lines

function json(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  )
}

const shas: Shas = {
  tractates: [
    { title: 'Bava Metzia', he_title: 'בבא מציעא', seder: 'Seder Nezikin', amudim: ['94a'] },
  ],
  library: [],
}

const sugya: Sugya = {
  ref: 'Bava Metzia 94a',
  work: 'Bava Metzia',
  source: 'sefaria',
  segments: ['4', '5'].map((n) => ({
    ref: `Bava Metzia 94a:${n}`,
    texts: [{ language: 'he', version: 'v', license: 'CC-BY-SA', text: LINES[n]! }],
    commentary: [],
  })),
  notes: [],
  explained: {},
  previous: null,
  next: null,
  attribution: [],
}

const answer = (text: string): Answer => ({
  conversation_id: 7,
  status: 'answered',
  segments: [
    {
      text,
      citations: [
        { source_index: 0, ref: 'Bava Metzia 94a:4', language: 'he', cited_text: LINES['4']! },
      ],
    },
  ],
  notices: [],
  sources: [
    {
      index: 0,
      ref: 'Bava Metzia 94a:4',
      work: 'Bava Metzia',
      category: 'Talmud',
      url: 'https://www.sefaria.org/Bava_Metzia_94a.4',
      texts: [{ language: 'he', version: 'v', license: 'CC-BY-SA', text: LINES['4']! }],
    },
  ],
  unretrieved: [],
  decision: null,
  model: 'claude-opus-5-5',
})

const account = (left: number | null): User => ({
  id: 5,
  username: 'sara',
  display_name: 'Sara',
  role: 'LEARNER',
  plan: left === null ? 'pro' : 'free',
  subscriber: left === null,
  can_manage: false,
  usage:
    left === null ? null : { today: 3 - left, month: 3 - left, per_day: 3, per_month: 20, left },
})

const posted: unknown[] = []

function open(user: User, ask: () => Promise<Response>, page: Partial<Sugya> = {}) {
  posted.length = 0
  const kept: Conversation = {
    id: 7,
    mode: 'explain',
    anchor_ref: 'Bava Metzia 94a:4',
    title: 'x',
    messages: [
      { role: 'user', text: 'x', answer: null },
      { role: 'assistant', text: 'x', answer: answer('Kept from last time.') },
    ],
  }
  const fetch = vi.fn((url: string, init?: RequestInit) => {
    if (url === '/api/shas') return json(shas)
    if (url.startsWith('/api/sugya')) return json({ ...sugya, ...page })
    if (url.startsWith('/api/links')) return json({ ref: sugya.ref, groups: {} })
    if (url.startsWith('/api/anatomy')) return json({}, 404)
    if (url === '/api/conversations/7') return json(kept)
    if (url === '/api/ask') {
      posted.push(JSON.parse(String(init?.body)))
      return ask()
    }
    return json([])
  })
  vi.stubGlobal('fetch', fetch)
  const refresh = vi.fn()
  render(
    <I18nProvider>
      <AccountContext.Provider value={{ user, refresh }}>
        <SugyaView initialRef="Bava Metzia 94a" onChavruta={() => undefined} />
      </AccountContext.Provider>
    </I18nProvider>,
  )
  return refresh
}

const button = () => screen.findByRole('button', { name: /^הסבר לשורה 4/ })

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('explaining a line', () => {
  it('says what it costs a free account before it asks, and asks once', async () => {
    const refresh = open(account(2), () => json(answer('The Gemara asks why.')))
    await userEvent.click(await button())
    expect(screen.getByText(/זה עולה שאלה אחת מהשאלות החינמיות/)).toBeInTheDocument()
    expect(screen.getByText('נותרו 2 מתוך 3 שאלות חינם')).toBeInTheDocument()
    expect(posted).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'ביטול' }))
    expect(screen.queryByText(/זה עולה שאלה אחת/)).not.toBeInTheDocument()
    expect(await button()).toHaveFocus() // the keyboard stays on the line
    expect(posted).toEqual([])

    await userEvent.click(await button())
    refresh.mockClear()
    await userEvent.click(screen.getByRole('button', { name: 'כן, הסבירו לי' }))
    expect(await screen.findByText(/The Gemara asks why/)).toBeInTheDocument()
    expect(screen.getByText('הסבר של Claude · לא מקור')).toBeInTheDocument()
    expect(posted).toEqual([
      {
        question: 'בבא מציעא צ״ד ע״א, שורה 4: הסבירי את השורה, עם רש״י ותוספות.',
        mode: 'explain',
        anchor_ref: 'Bava Metzia 94a:4',
        request_id: expect.stringMatching(/^[0-9a-f]{32}$/),
      },
    ])
    expect(refresh).toHaveBeenCalled() // the free questions left

    // closing and opening again is not another question
    await userEvent.click(await button())
    expect(screen.queryByText(/The Gemara asks why/)).not.toBeInTheDocument()
    await userEvent.click(await button())
    expect(screen.getByText(/The Gemara asks why/)).toBeInTheDocument()
    expect(posted).toHaveLength(1)
  })

  it('opens an explanation the learner already has without asking, or a question left', async () => {
    open(account(0), () => json({}, 402), { explained: { 'Bava Metzia 94a:4': 7 } })
    const kept = await button()
    expect(within(kept).getByText('שמור')).toBeInTheDocument()
    await userEvent.click(kept)
    expect(await screen.findByText(/Kept from last time/)).toBeInTheDocument()
    expect(posted).toEqual([])
  })

  it('offers a subscription, and asks nothing, when no free question is left', async () => {
    open(account(0), () => json(answer('no')))
    await userEvent.click(await button())
    expect(screen.getByText(/השאלות החינמיות לתקופה הזו נוצלו/)).toBeInTheDocument()
    expect(posted).toEqual([])
  })

  it('explains at once for a subscriber', async () => {
    open(account(null), () => json(answer('At once.')))
    await userEvent.click(await button())
    expect(await screen.findByText(/At once/)).toBeInTheDocument()
  })

  it.each([
    ['the quota ran out meanwhile', 402, {}, /השאלות החינמיות לתקופה הזו נוצלו/],
    ['the monthly budget is spent', 503, { reason: 'budget' }, /השאלות נגמרו לחודש הזה/],
    [
      'too many questions in a short time',
      429,
      { reason: 'call_limit' },
      /נשלחו הרבה שאלות בזמן קצר/,
    ],
    ['Sefaria is down', 502, { reason: 'sefaria' }, /הטקסט מספריא.*לא נספרה בשאלות החינם/],
    ['the model is busy', 503, { reason: 'model_busy' }, /עומס אצל Claude.*לא נספרה בשאלות החינם/],
    ['the server is not connected to Claude', 503, { reason: 'no_model' }, /הסבר לשורה/],
    ['the server is down, by its proxy', 502, {}, /השרת לא עונה כרגע/],
  ])('says in Hebrew that %s', async (_, status, more, text) => {
    open(account(1), () => json({ detail: 'in English', ...more }, status))
    await userEvent.click(await button())
    await userEvent.click(screen.getByRole('button', { name: 'כן, הסבירו לי' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    expect(screen.queryByText(/in English/)).not.toBeInTheDocument()
  })

  it('sends the same question again on request, and shows the answer the server kept', async () => {
    const dropped = () => Promise.reject(new TypeError('Failed to fetch'))
    const replies = [
      () => json({ detail: 'x', reason: 'model_busy' }, 503),
      dropped, // with the answer on its way: the server counted and kept it
      () => json({ detail: 'x', reason: 'still_answering' }, 409),
      () => json(answer('It was already explained.')),
    ]
    const user = account(1)
    open(user, () => replies.shift()!())
    await userEvent.click(await button())
    await userEvent.click(screen.getByRole('button', { name: 'כן, הסבירו לי' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/עומס אצל Claude/)
    await userEvent.click(screen.getByRole('button', { name: 'לנסות שוב' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/^אין חיבור לאינטרנט/)
    expect(screen.queryByText(/Failed to fetch|TypeError/)).not.toBeInTheDocument()

    // it was the last free question: closed and opened, the line still offers to try again, not a plan
    user.usage!.left = 0
    await userEvent.click(await button())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await userEvent.click(await button())
    expect(screen.queryByText(/השאלות החינמיות לתקופה הזו נוצלו/)).not.toBeInTheDocument()
    expect(screen.queryByText(/זה עולה שאלה אחת/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'לנסות שוב' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/עוד עונה על השאלה הזו/)
    await userEvent.click(screen.getByRole('button', { name: 'לנסות שוב' }))
    expect(await screen.findByText(/It was already explained/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(posted).toHaveLength(4)
    // the same question each time, by its id: the server answers it once and counts it once
    expect(new Set(posted.map((x) => JSON.stringify(x))).size).toBe(1)
  })

  it('goes back to the cost, or the plan, after a failure that trying again will not change', async () => {
    const user = account(1)
    open(user, () => json({ detail: 'x', reason: 'quota' }, 402))
    await userEvent.click(await button())
    await userEvent.click(screen.getByRole('button', { name: 'כן, הסבירו לי' }))
    expect(await screen.findByText(/השאלות החינמיות לתקופה הזו נוצלו/)).toBeInTheDocument()
    await userEvent.click(await button())
    await userEvent.click(await button()) // on the next day
    expect(screen.getByText(/זה עולה שאלה אחת מהשאלות החינמיות/)).toBeInTheDocument()
    expect(posted).toHaveLength(1)
  })

  it('opens the source of a citation in its own answer', async () => {
    open(account(null), () => json(answer('Each line has its own.')), {
      explained: { 'Bava Metzia 94a:5': 7 },
    })
    await userEvent.click(await button())
    await userEvent.click(await screen.findByRole('button', { name: /^הסבר לשורה 5/ }))
    await waitFor(() => expect(screen.getAllByText(/^מקורות \(1\/1\)/)).toHaveLength(2))
    const ids = [...document.querySelectorAll('.source')].map((x) => x.id)
    expect(new Set(ids).size).toBe(2)
    const second = screen.getByText(/Kept from last time/).closest<HTMLElement>('.answer')!
    await userEvent.click(within(second).getByRole('button', { name: '1' }))
    expect(second.querySelector('details')).toHaveAttribute('open')
    expect(document.querySelectorAll('.source.open')).toHaveLength(1)
    expect(second.querySelector('.source.open')).not.toBeNull()
  })
})
