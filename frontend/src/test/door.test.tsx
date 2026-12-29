import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AccountContext } from '../account'
import { berakhot37b } from '../anatomy/berakhot37b'
import { api, ApiError } from '../api'
import { App } from '../App'
import { Ask } from '../components/Ask'
import { ErrorNotice } from '../components/ErrorNotice'
import { explain } from '../errors'
import { I18nProvider } from '../i18n'
import { door } from '../strings/door'
import type { Shas, Sugya, User } from '../types'
import daf from './anatomy-daf.json'
import { asSoonAs } from './soon'

const DAF = daf as Record<string, { lines: Record<string, string>; commentary: string[] }>

function json(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

const status = {
  closed: false,
  until: null,
  reason: null,
  reason_he: null,
  source: 'hebcal',
  guest_reading: true,
  signup: true,
  signup_code: true,
  billing: false,
}

const shas: Shas = {
  tractates: [
    { title: 'Berakhot', he_title: 'ברכות', seder: 'Seder Zeraim', amudim: ['37a', '37b'] },
    { title: 'Arakhin', he_title: 'ערכין', seder: 'Seder Kodashim', amudim: ['14a', '14b'] },
  ],
  library: ['Berakhot'],
}

function sugya(ref: string): Sugya {
  const lines = DAF[ref]?.lines ?? { 1: 'מלתא אגב אורחיה', 2: 'קא משמע לן' }
  return {
    ref,
    work: ref.split(' ').slice(0, -1).join(' '),
    source: 'library',
    segments: Object.entries(lines).map(([n, text]) => ({
      ref: `${ref}:${n}`,
      texts: [{ language: 'he', version: 'v', license: 'CC-BY-SA', text }],
      commentary: [],
    })),
    notes: [],
    previous: null,
    next: null,
    attribution: [],
  }
}

const sara: User = { id: 5, username: 'sara', display_name: 'Sara', role: 'LEARNER', usage: null }
/** a new learner on the free plan, with their three questions of the day */
const free: User = {
  ...sara,
  plan: 'free',
  subscriber: false,
  usage: { today: 0, month: 0, per_day: 3, per_month: 20, left: 3 },
}
const boss: User = { ...sara, id: 1, username: 'admin', role: 'ADMIN' }
const NOTE = { id: 9, ref: 'Berakhot 37b:1', body: 'הערה של שרה', updated_at: '2026-12-01' }

/** A server with the guest routes open, the others closed until someone signs in. */
function server(
  over: Record<string, (init?: RequestInit) => Promise<Response>> = {},
  as?: User,
  member = sara,
) {
  const state = { user: as ?? null }
  const asked: string[] = []
  const written: (typeof NOTE)[] = []
  /** what a guest may read says that it was read as a guest */
  const read = async (body: unknown) => {
    const response = await json(body)
    if (!state.user) response.headers.set('X-Chavruta-Viewer', 'guest')
    return response
  }
  const fetch = vi.fn((url: string, init?: RequestInit) => {
    const [path = '', search = ''] = url.split('?')
    const method = init?.method ?? 'GET'
    asked.push(`${method} ${path}`)
    const ref = new URLSearchParams(search).get('ref') ?? ''
    const own = over[`${method} ${path}`] ?? over[path]
    if (own) return own(init)
    if (path === '/api/status') return json(status)
    if (path === '/api/session' && method === 'POST') {
      state.user = member
      return json(member)
    }
    if (path === '/api/session') {
      state.user = null
      return json(null, 204)
    }
    if (path === '/api/shas') return read(shas)
    if (path === '/api/works') return read([])
    if (path === '/api/sugya')
      return read({
        ...sugya(ref),
        notes: state.user && ref === 'Berakhot 37b' ? [...written, NOTE] : [],
      })
    if (path === '/api/links') return read({ ref, groups: {}, total: 0 })
    if (path === '/api/anatomy') return json({ detail: 'none', reason: 'no_anatomy' }, 404)
    if (path === '/api/words')
      return json({ word: '', letters: '', abbreviation: false, entries: [], skipped: [] })
    if (path === '/api/daf-yomi')
      return json({
        date: '2026-12-24',
        ref: 'Arakhin 14',
        in_library: true,
        open: 'Arakhin 14a',
        url: null,
      })
    if (!state.user) return json({ detail: 'sign in first', reason: 'sign_in' }, 401)
    if (path === '/api/me') return json(state.user)
    if (path === '/api/notes' && method === 'POST') {
      const { ref, body } = JSON.parse(init?.body as string) as { ref: string; body: string }
      const note = { ...NOTE, id: 11 + written.length, ref, body }
      written.unshift(note)
      return json(note, 201)
    }
    return json([])
  })
  vi.stubGlobal('fetch', fetch)
  return { asked, state }
}

const app = () =>
  render(
    <I18nProvider>
      <App />
    </I18nProvider>,
  )

async function signIn(dialog = screen.getByRole('dialog')) {
  const box = within(dialog)
  await userEvent.clear(box.getByLabelText('שם משתמש'))
  await userEvent.type(box.getByLabelText('שם משתמש'), 'sara')
  await userEvent.type(box.getByLabelText('סיסמה'), 'a-good-password')
  await userEvent.click(box.getByRole('button', { name: 'כניסה' }))
}

/** A paragraph by its whole text, though its words are separate elements (the dictionary). */
const paragraph = (text: string) => (_: string, el: Element | null) =>
  el?.tagName === 'P' && el.textContent === text

const settled = () => act(() => new Promise((r) => setTimeout(r, 30)))
const header = () => within(document.querySelector<HTMLElement>('.topbar')!)

beforeEach(() => {
  localStorage.clear()
  Element.prototype.scrollIntoView = vi.fn()
  window.history.replaceState(null, '', '/')
})
afterEach(async () => {
  await settled() // a history entry that is being left belongs to this test
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('a link to a daf, for someone with no account', () => {
  it('opens the daf at the step, with its anatomy, and asks for nothing personal', async () => {
    window.history.replaceState(null, '', '/daf/Berakhot_37b?step=3')
    const { asked } = server()
    app()
    const third = berakhot37b.steps[2]!
    expect(await screen.findByRole('heading', { name: third.title })).toBeInTheDocument()
    expect(screen.queryByLabelText('סיסמה')).not.toBeInTheDocument()
    expect(header().getByRole('button', { name: 'כניסה' })).toBeInTheDocument()
    await settled()
    const closed = asked.filter(
      (a) => !/^GET \/api\/(status|me|shas|works|sugya|links|anatomy|daf-yomi)$/.test(a),
    )
    expect(closed).toEqual([])
  })

  it('says in place what takes an account, and comes back to the same step after signing in', async () => {
    window.history.replaceState(null, '', '/daf/Berakhot_37b?step=3')
    const { asked } = server()
    app()
    const third = berakhot37b.steps[2]!
    await screen.findByRole('heading', { name: third.title })
    const line = document.getElementById('Berakhot 37b:1')!
    await userEvent.click(within(line).getByRole('button', { name: 'הוספת הערה' }))
    expect(within(line).getByText(/כדי לשמור הערה על הקטע הזה צריך להיכנס/)).toBeInTheDocument()
    const enter = within(line).getByRole('button', { name: 'כניסה או פתיחת חשבון' })
    expect(enter).toHaveFocus()
    expect(asked).not.toContain('POST /api/notes')
    await userEvent.click(enter)
    // the daf is still there, behind the sign-in
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(document.getElementById('Berakhot 37b:1')).toBe(line)
    await signIn()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(document.getElementById('Berakhot 37b:1')).toBe(line) // not even drawn again
    expect(screen.getByRole('heading', { name: third.title })).toBeInTheDocument()
    await settled()
    expect(window.location.pathname + window.location.search).toBe('/daf/Berakhot_37b?step=3')
    expect(await screen.findByText(NOTE.body)).toBeInTheDocument() // their own notes are read now
    expect(within(line).getByRole('button', { name: 'הוספת הערה' })).toHaveFocus()
    expect(within(line).queryByText(/כדי לשמור הערה/)).not.toBeInTheDocument()
  })

  it('closes the sign-in with Back, and stays on the daf', async () => {
    window.history.replaceState(null, '', '/daf/Berakhot_37b')
    server()
    app()
    await screen.findByRole('heading', { name: 'ברכות ל״ז ע״ב' })
    await userEvent.click(header().getByRole('button', { name: 'כניסה' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    act(() => window.history.back())
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(window.location.pathname).toBe('/daf/Berakhot_37b')
    expect(screen.getByRole('heading', { name: 'ברכות ל״ז ע״ב' })).toBeInTheDocument()
    // and with its button, after which Back is Back again
    await userEvent.click(header().getByRole('button', { name: 'כניסה' }))
    await userEvent.click(screen.getByRole('button', { name: 'סגירה' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('offers an anatomy that is not written yet only with an account, and asks no model', async () => {
    window.history.replaceState(null, '', '/daf/Arakhin_14a')
    const { asked } = server()
    app()
    await userEvent.click(await screen.findByRole('button', { name: 'פרקו לי את הסוגיה' }))
    expect(screen.getByText(/כדי לבקש אנטומיה לעמוד הזה צריך להיכנס/)).toBeInTheDocument()
    expect(asked).not.toContain('POST /api/anatomy')
    // cancelling gives the focus back
    await userEvent.click(screen.getByRole('button', { name: 'ביטול' }))
    expect(screen.getByRole('button', { name: 'פרקו לי את הסוגיה' })).toHaveFocus()
    // and it is about this amud: it does not follow to the next one
    await userEvent.click(screen.getByRole('button', { name: 'פרקו לי את הסוגיה' }))
    await userEvent.selectOptions(screen.getByLabelText('סוגיה'), 'Arakhin 14b')
    await screen.findByRole('heading', { name: 'ערכין י״ד ע״ב' })
    expect(screen.queryByText(/כדי לבקש אנטומיה/)).not.toBeInTheDocument()
  })
})

/** An anatomy as the server gives it: who checked it is told to an account, reports to the admin. */
const written = (viewer: User | null) => ({
  ref: 'Arakhin 14a',
  model: 'claude-opus-5-5',
  created_at: '2026-12-02T12:00:00Z',
  status: 'reviewed',
  reviewed_at: '2026-12-06T12:00:00Z',
  corrections: 0,
  ...(viewer && { reviewed_by: 'Shoham' }),
  anatomy: {
    title: 'שם הסוגיה',
    lede: 'על מה היא',
    lane_a: 'צד אחד',
    lane_b: 'צד שני',
    parts: [{ lines: [1, 2], name: 'הקטע', sub: '', text: '' }],
    focus: 0,
    steps: [1, 2].map((line) => ({
      line,
      lane: 'c',
      kind: 'מימרא',
      who: 'הגמרא',
      title: `כותרת ${line}`,
      short: 'קצר',
      mark: line === 1 ? 'מלתא' : 'קא',
      gloss: 'הסבר',
      rashi: [],
      tosafot: [],
    })),
    caveats: [],
  },
})

describe('explaining, reporting and the dictionary, for someone with no account', () => {
  const line = async () => {
    await screen.findByRole('heading', { name: 'ערכין י״ד ע״א' })
    return within(document.getElementById('Arakhin 14a:2')!)
  }

  it('says what explaining a line takes, and goes on from that line at its cost', async () => {
    window.history.replaceState(null, '', '/daf/Arakhin_14a')
    const ANSWER = { segments: [{ text: 'כך מבינים את השורה', citations: [] }], notices: [] }
    const { asked } = server(
      {
        'POST /api/ask': () =>
          json({ status: 'answered', sources: [], unretrieved: [], conversation_id: 3, ...ANSWER }),
      },
      undefined,
      free,
    )
    app()
    const at = await line()
    await userEvent.click(at.getByRole('button', { name: /^הסבר לשורה/ }))
    expect(at.getByText(/כדי לקבל הסבר מ-Claude צריך להיכנס/)).toBeInTheDocument()
    expect(at.queryByText(/זה עולה שאלה אחת/)).not.toBeInTheDocument()
    await userEvent.click(at.getByRole('button', { name: 'כניסה או פתיחת חשבון' }))
    await signIn()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(at.queryByText(/צריך להיכנס/)).not.toBeInTheDocument()
    expect(at.getByRole('button', { name: /^הסבר לשורה/ })).toHaveFocus()
    expect(asked).not.toContain('POST /api/ask') // signing in is not a yes to spending a question
    await userEvent.click(at.getByRole('button', { name: /^הסבר לשורה/ }))
    expect(at.getByText('נותרו 3 מתוך 3 שאלות חינם')).toBeInTheDocument()
    await userEvent.click(at.getByRole('button', { name: 'כן, הסבירו לי' }))
    expect(await at.findByText(/כך מבינים את השורה/)).toBeInTheDocument()
    expect(asked.filter((a) => a === 'POST /api/ask')).toHaveLength(1)
  })

  it('opens an explanation they already had, when it is read after signing in', async () => {
    window.history.replaceState(null, '', '/daf/Arakhin_14a')
    let give: (r: Response) => void = () => undefined
    const later = new Promise<Response>((r) => (give = r))
    let reads = 0
    const kept = { status: 'answered', segments: [{ text: 'מהפעם הקודמת', citations: [] }] }
    const { asked } = server(
      {
        '/api/sugya': () => (++reads === 1 ? json(sugya('Arakhin 14a')) : later),
        '/api/conversations/7': () =>
          json({
            id: 7,
            mode: 'explain',
            anchor_ref: 'Arakhin 14a:2',
            title: 'x',
            messages: [
              { role: 'assistant', text: '', answer: { ...kept, notices: [], sources: [] } },
            ],
          }),
      },
      undefined,
      free,
    )
    app()
    const at = await line()
    await userEvent.click(header().getByRole('button', { name: 'כניסה' }))
    await signIn()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await userEvent.click(at.getByRole('button', { name: /^הסבר לשורה/ }))
    expect(at.getByText(/זה עולה שאלה אחת/)).toBeInTheDocument()
    give(await json({ ...sugya('Arakhin 14a'), explained: { 'Arakhin 14a:2': 7 } }))
    expect(await at.findByText('מהפעם הקודמת')).toBeInTheDocument()
    expect(at.queryByText(/זה עולה שאלה אחת/)).not.toBeInTheDocument()
    expect(asked).not.toContain('POST /api/ask')
  })

  it('says what a report takes, not who checked the anatomy, and is back at the same step', async () => {
    window.history.replaceState(null, '', '/daf/Arakhin_14a?step=2')
    const seen = server({
      'GET /api/anatomy': () => json(written(seen.state.user)),
      'POST /api/anatomy/reports': () => json({ id: 1 }, 201),
    })
    app()
    await screen.findByRole('heading', { name: 'כותרת 2' })
    expect(screen.getByText(/^נבדקה מול הדף ·/)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('Shoham')
    await userEvent.click(screen.getByRole('button', { name: 'מצאתי טעות בשלב הזה' }))
    expect(screen.getByText(/כדי לדווח על טעות צריך להיכנס/)).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'כניסה או פתיחת חשבון' }))
    await signIn()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText(/נבדקה מול הדף בידי Shoham/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'כותרת 2' })).toBeInTheDocument()
    const report = screen.getByRole('button', { name: 'מצאתי טעות בשלב הזה' })
    expect(report).toHaveFocus()
    await userEvent.click(report)
    await userEvent.type(screen.getByRole('textbox', { name: 'מה לא נכון בשלב הזה?' }), 'טעות')
    await userEvent.click(screen.getByRole('button', { name: 'שליחה' }))
    expect(await screen.findByText('תודה, הדיווח נשלח.')).toBeInTheDocument()
    expect(seen.asked.filter((a) => a.endsWith('/reports'))).toHaveLength(1)
  })

  it('takes with it, on signing out, what was explained and who checked the anatomy', async () => {
    window.history.replaceState(null, '', '/daf/Arakhin_14a')
    const seen = server(
      {
        'GET /api/anatomy': () => json(written(seen.state.user)),
        '/api/sugya': () =>
          json({
            ...sugya('Arakhin 14a'),
            explained: seen.state.user ? { 'Arakhin 14a:2': 7 } : {},
          }),
        '/api/conversations/7': () =>
          json({
            messages: [
              {
                role: 'assistant',
                text: '',
                answer: {
                  status: 'answered',
                  segments: [{ text: 'ההסבר של שרה', citations: [] }],
                  notices: [],
                  sources: [],
                },
              },
            ],
          }),
      },
      sara,
    )
    app()
    const at = await line()
    expect(await screen.findByText(/בידי Shoham/)).toBeInTheDocument()
    await userEvent.click(at.getByRole('button', { name: /^הסבר לשורה/ }))
    expect(await at.findByText('ההסבר של שרה')).toBeInTheDocument()
    await userEvent.click(at.getByRole('button', { name: 'הוספת הערה' }))
    await userEvent.type(at.getByRole('textbox', { name: 'הוספת הערה' }), 'מחשבה פרטית')
    await userEvent.click(screen.getByRole('button', { name: 'החשבון שלי' }))
    await userEvent.click(screen.getByRole('button', { name: 'יציאה' }))
    await waitFor(() => expect(screen.queryByText('ההסבר של שרה')).not.toBeInTheDocument())
    expect(at.queryByText('שמור')).not.toBeInTheDocument()
    expect(at.queryByRole('textbox')).not.toBeInTheDocument()
    await waitFor(() => expect(document.body).not.toHaveTextContent('Shoham'))
    expect(screen.getByText(/^נבדקה מול הדף ·/)).toBeInTheDocument()
  })

  it('opens a word in the dictionary, and looks it up again after the limit and a sign-in', async () => {
    window.history.replaceState(null, '', '/daf/Arakhin_14a')
    const seen = server({
      '/api/words': () =>
        seen.state.user
          ? json({ word: 'משמע', letters: 'משמע', abbreviation: false, entries: [], skipped: [] })
          : json({ detail: 'x', reason: 'guest_limit' }, 429),
    })
    app()
    const at = await line()
    await userEvent.click(at.getByText('משמע'))
    const card = await screen.findByRole('dialog', { name: /משמע/ })
    expect(await within(card).findByRole('alert')).toHaveTextContent(/דפים או מילים בזמן קצר/)
    await userEvent.click(within(card).getByRole('button', { name: 'כניסה' }))
    const door = screen.getByRole('dialog', { name: 'כניסה' })
    await userEvent.keyboard('{Escape}') // it closes the sign-in, not the card below it
    expect(card).toBeInTheDocument()
    await signIn(door)
    expect(await within(card).findByText(/המילה לא נמצאה במילונים/)).toBeInTheDocument()
  })
})

describe('the other screens, for someone with no account', () => {
  it('starts with what this is and a sugya that is ready, and the sign-in below', async () => {
    server()
    app()
    expect(
      await screen.findByRole('heading', { level: 1, name: /שותפה ללימוד גמרא/ }),
    ).toBeInTheDocument()
    expect(screen.getByText(/הקריאה פתוחה לכולם, בלי הרשמה/)).toBeInTheDocument()
    const ways = within(screen.getByRole('region', { name: 'שלוש דרכים ללמוד כאן' }))
    const [first, , ask] = ways.getAllByRole('button')
    expect(first).toHaveTextContent('לראות סוגיה כמכונה')
    await userEvent.click(ask!)
    expect(screen.getByText('כדי לשאול שאלה צריך להיכנס לחשבון.')).toBeInTheDocument()
    await userEvent.click(first!)
    // the sugya is there, and plays: its opening words are on the page and in the player
    expect(await screen.findByText(berakhot37b.lede, { selector: '.an-lede' })).toBeInTheDocument()
    const player = await screen.findByRole('complementary', { name: 'הסוגיה מתנגנת' })
    expect(within(player).getByText(berakhot37b.lede)).toBeInTheDocument()
    expect(window.location.pathname).toBe('/daf/Berakhot_37b')
  })

  it('shows the Daf Yomi, and says what a plan and notes take', async () => {
    const { asked } = server()
    app()
    await screen.findByRole('heading', { level: 1 })
    const nav = within(screen.getByRole('navigation', { name: 'main' }))
    await userEvent.click(nav.getByRole('button', { name: 'הערות' }))
    expect(screen.getByText(/רק אתם רואים אותן/)).toBeInTheDocument()
    await userEvent.click(nav.getByRole('button', { name: 'לימוד יומי' }))
    expect(await screen.findByText('ערכין י״ד')).toBeInTheDocument()
    expect(screen.getByText(/כדי לשמור תוכנית לימוד/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'ללמוד את הדף' }))
    expect(await screen.findByText(paragraph('מלתא אגב אורחיה'))).toBeInTheDocument()
    expect(asked.some((a) => /plans|cards|notes|conversations/.test(a))).toBe(false)
  })

  it('is the sign-in screen, as before, where the server does not open reading', async () => {
    window.history.replaceState(null, '', '/daf/Berakhot_37b')
    const { asked } = server({ '/api/status': () => json({ ...status, guest_reading: false }) })
    app()
    await screen.findByRole('heading', { name: 'כניסה' })
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(asked).not.toContain('GET /api/sugya')
    expect(screen.getByText(/שכחתם את הסיסמה\? בקשו ממי שהזמין אתכם/)).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText('שם משתמש'))
    await userEvent.type(screen.getByLabelText('שם משתמש'), ' Sara ')
    await userEvent.type(screen.getByLabelText('סיסמה'), 'a-good-password')
    await userEvent.click(screen.getByRole('button', { name: 'כניסה' }))
    expect(await screen.findByText(NOTE.body)).toBeInTheDocument()
  })
})

describe('a failure in words', () => {
  const ask = (user: User = sara) =>
    render(
      <I18nProvider>
        <AccountContext.Provider value={{ user, refresh: () => undefined }}>
          <Ask anchorRef={null} onLeaveChavruta={() => undefined} />
        </AccountContext.Provider>
      </I18nProvider>,
    )
  const QUESTION = 'מאימתי קורין את שמע בערבית?'
  const answer = {
    status: 'answered',
    segments: [{ text: 'משעה שהכהנים נכנסים', citations: [] }],
    notices: [],
    sources: [],
    unretrieved: [],
    decision: null,
    model: null,
    conversation_id: 3,
  }

  it('keeps a question that Claude was too busy for, and sends it again on request', async () => {
    let tries = 0
    const sent: unknown[] = []
    server(
      {
        '/api/ask': (init) => {
          sent.push(JSON.parse(String(init?.body)))
          tries += 1
          return tries === 1
            ? json({ detail: "Claude's API did not answer", reason: 'model_busy' }, 503)
            : json(answer)
        },
      },
      sara,
    )
    const usage = { today: 0, month: 0, per_day: 3, per_month: 20, left: 3 }
    ask({ ...sara, plan: 'free', usage })
    await userEvent.click(screen.getByText(QUESTION))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/יש כרגע עומס אצל Claude/)
    expect(alert).toHaveTextContent(/לא נספרה בשאלות החינם/)
    expect(alert).not.toHaveTextContent(/API did not/)
    await userEvent.click(within(alert).getByRole('button', { name: 'לנסות שוב' }))
    expect(await screen.findByText(/משעה שהכהנים נכנסים/)).toBeInTheDocument()
    expect(document.querySelectorAll('.msg-user')).toHaveLength(1) // asked once on the screen
    expect(sent).toEqual([sent[0], sent[0]])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('gives the question back to be worded differently, and the new one takes its place', async () => {
    let tries = 0
    server(
      {
        '/api/ask': () => {
          tries += 1
          return tries === 1 ? json({ detail: 'x', reason: 'model_rejected' }, 502) : json(answer)
        },
      },
      sara,
    )
    ask()
    await userEvent.click(screen.getByText(QUESTION))
    expect(await screen.findByRole('alert')).toHaveTextContent(/נסחו אותה אחרת/)
    expect(screen.queryByRole('button', { name: 'לנסות שוב' })).not.toBeInTheDocument()
    const box = screen.getByLabelText('שאלה')
    expect(box).toHaveValue(QUESTION)
    await userEvent.type(box, ' בקצרה{Enter}')
    await screen.findByText(/משעה שהכהנים נכנסים/)
    expect(document.querySelector('.msg-user')).toHaveTextContent(`${QUESTION} בקצרה`)
    expect(document.querySelectorAll('.msg-user')).toHaveLength(1)
  })

  it('sends a question that may have been answered again as the same one, and a new one as new', async () => {
    const sent: { question: string; request_id: string }[] = []
    server(
      {
        '/api/ask': (init) => {
          sent.push(JSON.parse(String(init?.body)))
          return sent.length <= 2
            ? Promise.reject(new TypeError('Failed to fetch')) // with the answer on its way
            : json(answer)
        },
      },
      sara,
    )
    ask()
    await userEvent.click(screen.getByText(QUESTION))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/אין חיבור לאינטרנט/)
    // typed again instead of pressing the button, it is still the same question
    await userEvent.type(screen.getByLabelText('שאלה'), `${QUESTION}{Enter}`)
    await waitFor(() => expect(sent).toHaveLength(2))
    await userEvent.click(await screen.findByRole('button', { name: 'לנסות שוב' }))
    await screen.findByText(/משעה שהכהנים נכנסים/)
    expect(document.querySelectorAll('.msg-user')).toHaveLength(1)
    await userEvent.type(screen.getByLabelText('שאלה'), `${QUESTION}{Enter}`)
    await waitFor(() => expect(document.querySelectorAll('.msg-user')).toHaveLength(2))
    const ids = sent.map((x) => x.request_id)
    expect(ids[0]).toMatch(/^[0-9a-f]{32}$/)
    expect(ids.slice(0, 3)).toEqual([ids[0], ids[0], ids[0]])
    expect(ids).toHaveLength(4)
    expect(ids[3]).not.toBe(ids[0]) // it was answered: asking it once more is another question
  })

  it('lets someone whose session ended sign in and go on with the same question', async () => {
    let tries = 0
    server(
      {
        '/api/ask': () => {
          tries += 1
          return tries === 1
            ? json({ detail: 'sign in first', reason: 'sign_in' }, 401)
            : json(answer)
        },
      },
      sara,
    )
    app()
    await userEvent.click(await screen.findByText(QUESTION))
    const alert = await screen.findByRole('alert')
    await userEvent.click(within(alert).getByRole('button', { name: 'כניסה' }))
    await signIn()
    expect(await screen.findByText(/משעה שהכהנים נכנסים/)).toBeInTheDocument()
    expect(document.querySelectorAll('.msg-user')).toHaveLength(1)
  })

  it('opens the sign-in by itself when the session ended, and goes on from the same place', async () => {
    const sent: unknown[] = []
    const seen = server(
      {
        '/api/ask': (init) => {
          sent.push(JSON.parse(String(init?.body)))
          return seen.state.user
            ? json(answer)
            : json({ detail: 'sign in first', reason: 'sign_in' }, 401)
        },
      },
      sara,
    )
    app()
    const question = await screen.findByText(QUESTION)
    seen.state.user = null // it ended while the app was open
    await userEvent.click(question)
    const dialog = await screen.findByRole('dialog', { name: 'כניסה' })
    expect(document.querySelector('.msg-user')).toHaveTextContent(QUESTION) // behind it, as it was
    await signIn(dialog)
    expect(await screen.findByText(/משעה שהכהנים נכנסים/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByText(/להיכנס שוב לחשבון/)).not.toBeInTheDocument()
    expect(document.querySelectorAll('.msg-user')).toHaveLength(1)
    expect(sent).toEqual([sent[0], sent[0]])
  })

  /** Reads the daf, and writes a note on its first line after the session ended. */
  const noteAfterTheEnd = async (member: User) => {
    window.history.replaceState(null, '', '/daf/Berakhot_37b?step=3')
    const seen = server({}, sara, member)
    app()
    await screen.findByText(NOTE.body)
    const line = document.getElementById('Berakhot 37b:1')!
    await userEvent.click(within(line).getByRole('button', { name: 'הוספת הערה' }))
    await userEvent.type(within(line).getByRole('textbox', { name: 'הוספת הערה' }), 'לא לשכוח')
    seen.state.user = null
    await userEvent.click(within(line).getByRole('button', { name: 'שמירה' }))
    const saves = () => seen.asked.filter((a) => a === 'POST /api/notes')
    return { line, saves, dialog: await screen.findByRole('dialog', { name: 'כניסה' }) }
  }

  it('saves the note that was being written, once the same person is back', async () => {
    const { line, saves, dialog } = await noteAfterTheEnd(sara)
    expect(within(line).getByRole('textbox', { name: 'הוספת הערה' })).toHaveValue('לא לשכוח')
    expect(saves()).toHaveLength(1)
    await signIn(dialog)
    await waitFor(() => expect(saves()).toHaveLength(2))
    expect(document.getElementById('Berakhot 37b:1')).toBe(line)
    expect(await within(line).findByText('לא לשכוח')).toBeInTheDocument()
    await settled()
    expect(saves()).toHaveLength(2)
    expect(window.location.pathname + window.location.search).toBe('/daf/Berakhot_37b?step=3')
    expect(screen.queryByText(/להיכנס שוב לחשבון/)).not.toBeInTheDocument()
  })

  it('does not save it in the account of someone else who signs in', async () => {
    const { saves, dialog } = await noteAfterTheEnd({ ...free, id: 6, username: 'rivka' })
    await signIn(dialog)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await settled()
    expect(saves()).toHaveLength(1)
    expect(screen.queryByDisplayValue('לא לשכוח')).not.toBeInTheDocument()
  })

  it('stays on the screen, with a way to sign in, when the sign-in is closed', async () => {
    const { line, dialog } = await noteAfterTheEnd(sara)
    await userEvent.click(within(dialog).getByRole('button', { name: 'סגירה' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await settled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument() // it does not open again by itself
    expect(within(line).getByRole('textbox', { name: 'הוספת הערה' })).toHaveValue('לא לשכוח')
    await userEvent.click(
      within(within(line).getByRole('alert')).getByRole('button', { name: 'כניסה' }),
    )
    expect(await screen.findByRole('dialog', { name: 'כניסה' })).toBeInTheDocument()
  })

  it('grades the card that was open, once, when the same person is back', async () => {
    window.history.replaceState(null, '', '/study')
    const card = { id: 4, ref: 'Berakhot 37b:1', front: 'מה מברכים?', back: 'מזונות' }
    const grades: unknown[] = []
    const seen = server(
      {
        'GET /api/cards': () => json(grades.length ? [] : [card]),
        '/api/cards/4/review': (init) => {
          if (!seen.state.user) return json({ detail: 'sign in first', reason: 'sign_in' }, 401)
          grades.push(JSON.parse(String(init?.body)))
          return json({})
        },
      },
      sara,
    )
    app()
    await screen.findByText('מה מברכים?')
    await userEvent.click(screen.getByRole('button', { name: 'הצגת התשובה' }))
    seen.state.user = null
    await userEvent.click(screen.getByRole('button', { name: 'טוב' }))
    const dialog = await screen.findByRole('dialog', { name: 'כניסה' })
    expect(screen.getByText('מזונות')).toBeInTheDocument() // the card is open behind it
    await signIn(dialog)
    await waitFor(() => expect(screen.queryByText('מה מברכים?')).not.toBeInTheDocument())
    await settled()
    expect(grades).toEqual([{ grade: 4 }])
  })

  it('says the session ended as soon as a daf is read as a guest reads it', async () => {
    window.history.replaceState(null, '', '/daf/Arakhin_14a')
    const { state } = server({}, sara)
    app()
    await screen.findByRole('heading', { name: 'ערכין י״ד ע״א' })
    expect(screen.queryByText(/להיכנס שוב לחשבון/)).not.toBeInTheDocument()
    state.user = null
    await userEvent.selectOptions(screen.getByLabelText('סוגיה'), 'Arakhin 14b')
    expect(await screen.findByText(/צריך להיכנס שוב לחשבון/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'ערכין י״ד ע״ב' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument() // nothing personal was pressed
  })

  it('keeps the daf open when the session ended, and reads the notes again after signing in', async () => {
    window.history.replaceState(null, '', '/daf/Berakhot_37b')
    const { state } = server({}, sara)
    app()
    await screen.findByText(NOTE.body)
    state.user = null
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    const said = await screen.findByText(/צריך להיכנס שוב לחשבון/)
    expect(screen.getByRole('heading', { name: 'ברכות ל״ז ע״ב' })).toBeInTheDocument()
    await userEvent.click(within(said).getByRole('button', { name: 'כניסה' }))
    await signIn()
    await waitFor(() => expect(screen.queryByText(/להיכנס שוב לחשבון/)).not.toBeInTheDocument())
    expect(await screen.findByText(NOTE.body)).toBeInTheDocument()
  })

  const lookAgain = () => act(() => void document.dispatchEvent(new Event('visibilitychange')))

  it('hides what is personal when the session is found to have ended, and shows it again after it', async () => {
    window.history.replaceState(null, '', '/daf/Berakhot_37b')
    const { state, asked } = server({}, sara)
    app()
    await screen.findByText(NOTE.body)
    const line = document.getElementById('Berakhot 37b:2')!
    await userEvent.click(within(line).getByRole('button', { name: 'הוספת הערה' }))
    const typed = within(line).getByRole('textbox', { name: 'הוספת הערה' })
    await userEvent.type(typed, 'לא לשכוח')
    state.user = null // it ended, and someone else may be at the computer
    lookAgain()
    await waitFor(() => expect(screen.getByText(NOTE.body)).not.toBeVisible())
    expect(typed).not.toBeVisible()
    expect(screen.queryByRole('button', { name: 'החשבון שלי' })).not.toBeInTheDocument()
    expect(within(line).getByText(DAF['Berakhot 37b']!.lines['2']!.split(' ')[0]!)).toBeVisible()
    // what takes an account opens the sign-in, and nothing that would not be seen
    const other = document.getElementById('Berakhot 37b:3')!
    await userEvent.click(within(other).getByRole('button', { name: 'הוספת הערה' }))
    await signIn(await screen.findByRole('dialog', { name: 'כניסה' }))
    await waitFor(() => expect(typed).toBeVisible())
    expect(typed).toHaveValue('לא לשכוח')
    expect(await screen.findByText(NOTE.body)).toBeVisible()
    expect(asked).not.toContain('POST /api/notes')
  })

  it('hides an open conversation too, also when the screen was only left in view', async () => {
    const timers = vi.spyOn(window, 'setInterval')
    const { state } = server({ '/api/ask': () => json(answer) }, sara)
    app()
    await userEvent.click(await screen.findByText(QUESTION))
    const answered = await screen.findByText(/משעה שהכהנים נכנסים/)
    state.user = null
    const look = timers.mock.calls.find(([, every]) => every === 5 * 60_000)![0] as () => void
    timers.mockRestore()
    act(look)
    expect(await screen.findByText(/מה ששמור בחשבון.* לא מוצג כאן/)).toBeVisible()
    expect(answered).not.toBeVisible()
    await userEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'כניסה' }))
    await signIn()
    await waitFor(() => expect(answered).toBeVisible())
    expect(screen.queryByText(/לא מוצג כאן/)).not.toBeInTheDocument()
  })

  it('is found to have ended from the first moment that someone is signed in', async () => {
    window.history.replaceState(null, '', '/study')
    const { state } = server({}, sara)
    asSoonAs(
      () => screen.queryByRole('button', { name: 'החשבון שלי' }),
      () => {
        state.user = null
        document.dispatchEvent(new Event('visibilitychange'))
      },
    )
    app()
    expect(await screen.findByText(/לא מוצג כאן/)).toBeVisible()
  })

  it('stays hidden when they try another screen, which opens the sign-in', async () => {
    window.history.replaceState(null, '', '/study')
    const { state } = server(
      { '/api/notes': () => json(state.user ? [NOTE] : {}, state.user ? 200 : 401) },
      sara,
    )
    app()
    await screen.findByRole('button', { name: 'החשבון שלי' })
    state.user = null
    lookAgain()
    await screen.findByText(/לא מוצג כאן/)
    await userEvent.click(header().getByRole('button', { name: 'הערות' }))
    const dialog = await screen.findByRole('dialog', { name: 'כניסה' })
    await settled()
    expect(screen.getByText(/לא מוצג כאן/)).toBeVisible()
    await signIn(dialog)
    expect(await screen.findByText(NOTE.body)).toBeVisible()
  })

  it('goes on with what was refused when the same person signs in again from another tab', async () => {
    const { state, asked } = server({}, sara)
    window.history.replaceState(null, '', '/daf/Berakhot_37b')
    app()
    await screen.findByText(NOTE.body)
    const line = document.getElementById('Berakhot 37b:1')!
    await userEvent.click(within(line).getByRole('button', { name: 'הוספת הערה' }))
    await userEvent.type(within(line).getByRole('textbox', { name: 'הוספת הערה' }), 'לא לשכוח')
    state.user = null
    await userEvent.click(within(line).getByRole('button', { name: 'שמירה' }))
    await screen.findByRole('dialog', { name: 'כניסה' })
    state.user = sara
    lookAgain()
    await waitFor(() => expect(asked.filter((a) => a === 'POST /api/notes')).toHaveLength(2))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.queryByText(/להיכנס שוב לחשבון/)).not.toBeInTheDocument()
  })

  describe('someone else signed in from another tab', () => {
    const rivka: User = { ...sara, id: 6, username: 'rivka', display_name: 'Rivka' }
    const HERS = { ...NOTE, id: 10, body: 'הערה של רבקה' }
    const both = () => {
      const seen = server(
        {
          '/api/notes': () => json(seen.state.user?.id === rivka.id ? [HERS] : [NOTE]),
          '/api/sugya': () =>
            json({
              ...sugya('Berakhot 37b'),
              notes: [seen.state.user?.id === rivka.id ? HERS : NOTE],
            }),
        },
        sara,
      )
      return seen.state
    }

    it('shows them their own notes, and nothing of the one before', async () => {
      window.history.replaceState(null, '', '/notes')
      const state = both()
      app()
      await screen.findByText(NOTE.body)
      state.user = rivka
      lookAgain()
      expect(await screen.findByText(HERS.body)).toBeInTheDocument()
      expect(screen.queryByText(NOTE.body)).not.toBeInTheDocument()
    })

    it('reads the open daf again for them', async () => {
      window.history.replaceState(null, '', '/daf/Berakhot_37b')
      const state = both()
      app()
      await screen.findByText(NOTE.body)
      state.user = rivka
      lookAgain()
      expect(await screen.findByText(HERS.body)).toBeInTheDocument()
      expect(screen.queryByText(NOTE.body)).not.toBeInTheDocument()
    })

    it('does not show them, even for a moment, what was hidden of the one before', async () => {
      window.history.replaceState(null, '', '/daf/Berakhot_37b')
      const state = both()
      app()
      await screen.findByText(NOTE.body)
      state.user = null
      lookAgain()
      await screen.findByText(/לא מוצג כאן/)
      let left: boolean | null = null
      asSoonAs(
        () => !screen.queryByText(/לא מוצג כאן/),
        () => (left = screen.queryByText(NOTE.body) !== null),
      )
      state.user = rivka
      lookAgain()
      expect(await screen.findByText(HERS.body)).toBeVisible()
      expect(left).toBe(false)
    })

    it('does not put them in the chavruta of the one before', async () => {
      window.history.replaceState(null, '', '/daf/Berakhot_37b')
      const state = both()
      app()
      await screen.findByText(NOTE.body)
      const line = document.getElementById('Berakhot 37b:2')!
      await userEvent.click(within(line).getByRole('button', { name: 'ללמוד בחברותא' }))
      expect(await screen.findByText(/ברכות ל״ז ע״ב, שורה 2/)).toBeInTheDocument()
      state.user = rivka
      lookAgain()
      await waitFor(() => expect(screen.queryByText(/ל״ז ע״ב, שורה 2/)).not.toBeInTheDocument())
      expect(screen.getByRole('textbox', { name: 'שאלה' })).toBeVisible()
    })
  })

  it('says there is no connection, on the first load and in the middle', async () => {
    let online = false
    vi.stubGlobal(
      'fetch',
      vi.fn(() => (online ? json(status) : Promise.reject(new TypeError('Failed to fetch')))),
    )
    await expect(api('/api/status')).rejects.toMatchObject({ status: 0, reason: 'offline' })
    app()
    expect(await screen.findByText(/אין חיבור לאינטרנט/)).toBeInTheDocument()
    online = true
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    )
    ask()
    await userEvent.click(screen.getByText(QUESTION))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/אין חיבור לאינטרנט/)
    expect(alert).not.toHaveTextContent(/Failed to fetch/)
    expect(within(alert).getByRole('button', { name: 'לנסות שוב' })).toBeInTheDocument()
  })

  it('reads a daf again after Sefaria was down', async () => {
    window.history.replaceState(null, '', '/daf/Arakhin_14a')
    let down = true
    server({
      '/api/sugya': () =>
        down ? json({ detail: 'x', reason: 'sefaria' }, 502) : json(sugya('Arakhin 14a')),
      '/api/links': () =>
        down
          ? json({ detail: 'x', reason: 'sefaria' }, 502)
          : json({ ref: 'Arakhin 14a', groups: {}, total: 0 }),
    })
    app()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/לא הצלחנו להביא את הטקסט מספריא/)
    down = false
    await userEvent.click(within(alert).getByRole('button', { name: 'לנסות שוב' }))
    expect(await screen.findByText(paragraph('מלתא אגב אורחיה'))).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('never shows the server text, whatever the answer was', () => {
    for (const [code, reason] of [
      [500, null],
      [503, null],
      [404, null],
      [418, 'something_new'],
      [429, null],
    ] as const) {
      const e = new ApiError(code, 'raw English text', null, reason)
      const { unmount } = render(
        <I18nProvider>
          <ErrorNotice error={e} onRetry={() => undefined} />
        </I18nProvider>,
      )
      expect(screen.getByRole('alert')).not.toHaveTextContent(/raw English/)
      unmount()
    }
    expect(explain(new Error('x'))).toMatchObject({ key: 'errUnknown', retry: true })
  })

  it('knows an answer that outlasted the proxy from a server it cannot reach', () => {
    const page = (code: number) => explain(new ApiError(code, '<html>', null, null))
    expect(page(524)).toMatchObject({ key: 'errStillAnswering', retry: true })
    for (const code of [502, 521, 523, 530]) {
      expect(page(code)).toMatchObject({ key: 'errServerDown', retry: true })
    }
  })

  it('has every sentence in Hebrew and in English', () => {
    for (const [key, text] of Object.entries(door)) {
      expect(text.he, key).toMatch(/[א-ת]/)
      expect(text.en, key).not.toMatch(/[א-ת]/)
    }
  })
})

describe('the password', () => {
  it('is changed from the account, with the current one, and says what happens elsewhere', async () => {
    const sent: unknown[] = []
    server(
      {
        '/api/password': (init) => {
          sent.push(JSON.parse(String(init?.body)))
          return sent.length === 1
            ? json({ detail: 'x', reason: 'wrong_password' }, 403)
            : json(null, 204)
        },
      },
      sara,
    )
    app()
    await userEvent.click(await screen.findByRole('button', { name: 'החשבון שלי' }))
    const box = within(screen.getByRole('dialog'))
    expect(box.getByText('sara')).toBeInTheDocument()
    await userEvent.type(box.getByLabelText('הסיסמה הנוכחית'), 'old-password')
    await userEvent.type(box.getByLabelText('סיסמה חדשה'), 'a-new-password')
    await userEvent.click(box.getByRole('button', { name: 'החלפת סיסמה' }))
    expect(await box.findByRole('alert')).toHaveTextContent('הסיסמה הנוכחית לא נכונה.')
    await userEvent.click(box.getByRole('button', { name: 'החלפת סיסמה' }))
    expect(await box.findByText(/הסיסמה הוחלפה/)).toBeInTheDocument()
    expect(sent[1]).toEqual({ current: 'old-password', new_password: 'a-new-password' })
    expect(box.getByLabelText('סיסמה חדשה')).toHaveValue('')
  })

  it('signs out from the account, and leaves a guest on the same daf without the notes', async () => {
    window.history.replaceState(null, '', '/daf/Berakhot_37b')
    server({}, sara)
    app()
    expect(await screen.findByText(NOTE.body)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'החשבון שלי' }))
    await userEvent.click(screen.getByRole('button', { name: 'יציאה' }))
    await waitFor(() => expect(screen.queryByText(NOTE.body)).not.toBeInTheDocument())
    expect(screen.getByRole('heading', { name: 'ברכות ל״ז ע״ב' })).toBeInTheDocument()
    expect(header().getByRole('button', { name: 'כניסה' })).toBeInTheDocument()
  })

  it('keeps a note whose answer comes after its writer left off the screen of whoever is next', async () => {
    const rivka: User = { ...sara, id: 6, username: 'rivka', display_name: 'Rivka' }
    let arrive: () => void = () => undefined
    const late = new Promise<void>((done) => (arrive = done))
    const theirs = { ...NOTE, id: 12, body: 'לא לשכוח' }
    window.history.replaceState(null, '', '/daf/Berakhot_37b')
    server({ 'POST /api/notes': () => late.then(() => json(theirs, 201)) }, sara, rivka)
    app()
    await screen.findByText(NOTE.body)
    const line = document.getElementById('Berakhot 37b:1')!
    const add = () => within(line).getByRole('button', { name: 'הוספת הערה' })
    await userEvent.click(add())
    await userEvent.type(within(line).getByRole('textbox', { name: 'הוספת הערה' }), theirs.body)
    await userEvent.click(within(line).getByRole('button', { name: 'שמירה' }))
    await userEvent.click(screen.getByRole('button', { name: 'החשבון שלי' }))
    await userEvent.click(screen.getByRole('button', { name: 'יציאה' }))
    await userEvent.click(await header().findByRole('button', { name: 'כניסה' }))
    await signIn(await screen.findByRole('dialog', { name: 'כניסה' }))
    await within(line).findByText(NOTE.body)
    await userEvent.click(add())
    await userEvent.type(within(line).getByRole('textbox', { name: 'הוספת הערה' }), 'של רבקה')
    arrive()
    await settled()
    expect(within(line).queryByText(theirs.body)).toBeNull()
    expect(within(line).getByRole('textbox', { name: 'הוספת הערה' })).toHaveValue('של רבקה')
  })

  it('is chosen anew from a one-time link, whose token leaves the address at once', async () => {
    window.history.replaceState(null, '', '/reset#one-time-token')
    const sent: unknown[] = []
    const { asked } = server({
      '/api/password/reset': (init) => {
        sent.push(JSON.parse(String(init?.body)))
        return json(sara)
      },
    })
    let shownWith = ''
    asSoonAs(
      () => screen.queryByLabelText('סיסמה חדשה'),
      () => (shownWith = window.location.href),
    )
    app()
    const box = await screen.findByLabelText('סיסמה חדשה')
    expect(shownWith).toMatch(/\/reset$/)
    expect(window.location.href).not.toContain('one-time-token')
    expect(asked.join()).not.toContain('one-time-token')
    await userEvent.click(screen.getByRole('button', { name: 'הצגת הסיסמה' }))
    expect(box).toHaveAttribute('type', 'text')
    await userEvent.type(box, 'a-new-password')
    await userEvent.click(screen.getByRole('button', { name: 'שמירת הסיסמה וכניסה' }))
    expect(await screen.findByText('הסיסמה נשמרה, ואתם מחוברים.')).toBeInTheDocument()
    expect(sent).toEqual([{ token: 'one-time-token', new_password: 'a-new-password' }])
    await userEvent.click(screen.getByRole('button', { name: 'להתחיל ללמוד' }))
    expect(await screen.findByLabelText('שאלה')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
  })

  it('explains a link that was used, and one that lost its end', async () => {
    window.history.replaceState(null, '', '/reset#used')
    server({ '/api/password/reset': () => json({ detail: 'x', reason: 'reset_link' }, 410) })
    const { unmount } = app()
    await userEvent.type(await screen.findByLabelText('סיסמה חדשה'), 'a-new-password')
    await userEvent.click(screen.getByRole('button', { name: 'שמירת הסיסמה וכניסה' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/הקישור כבר לא בתוקף/)
    unmount()
    app() // reloaded: the token is gone from the address
    expect(await screen.findByText(/חסר חלק מהקישור/)).toBeInTheDocument()
  })

  it('gets a one-time link from the admin, shown once with what to do with it', async () => {
    window.history.replaceState(null, '', '/library')
    server(
      {
        '/api/corpus': () =>
          json({
            works: [],
            library: { chunks: 0, refs: 0 },
            strictness: 'balanced',
            relevance_threshold: 0,
            llm_mode: 'replay',
          }),
        '/api/accounts': () =>
          json([
            { username: 'admin', display_name: 'admin', role: 'ADMIN', created_at: '2026-12-01' },
            { username: 'sara', display_name: 'שרה', role: 'LEARNER', created_at: '2026-12-02' },
          ]),
        '/api/accounts/sara/reset-link': () =>
          json({ path: '/reset#fresh-token', expires_at: '2026-12-25T20:00:00+00:00' }),
      },
      boss,
    )
    app()
    const user = userEvent.setup() // with a clipboard
    await user.click(await screen.findByText('חשבונות'))
    await user.click(await screen.findByRole('button', { name: 'קישור לסיסמה חדשה עבור sara' }))
    const link = await screen.findByRole('textbox', { name: 'קישור לסיסמה חדשה עבור sara' })
    expect(link).toHaveValue(`${window.location.origin}/reset#fresh-token`)
    // the server refuses one for the admin's own account, which has another way
    expect(screen.queryByRole('button', { name: /עבור admin/ })).not.toBeInTheDocument()
    expect(screen.getByText(/במסך ״החשבון שלי״/)).toBeInTheDocument()
    expect(screen.getByText(/הקישור מוצג רק עכשיו/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'העתקת הקישור' }))
    expect(await screen.findByRole('button', { name: 'הועתק' })).toBeInTheDocument()
  })
})
