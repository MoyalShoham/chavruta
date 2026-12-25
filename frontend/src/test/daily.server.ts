import { vi } from 'vitest'
import type { Card, Note, Shas, Sugya, User } from '../types'
import daf from './anatomy-daf.json'

/** A server for the tests of daily use, with notes and cards that are kept while a test runs. */

const DAF = daf as Record<string, { lines: Record<string, string>; commentary: string[] }>

export function json(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

export const shas: Shas = {
  tractates: [
    { title: 'Berakhot', he_title: 'ברכות', seder: 'Seder Zeraim', amudim: ['37a', '37b', '38a'] },
    { title: 'Arakhin', he_title: 'ערכין', seder: 'Seder Kodashim', amudim: ['14a', '14b'] },
  ],
  library: ['Berakhot'],
}

const order = shas.tractates.flatMap((x) => x.amudim.map((a) => `${x.title} ${a}`))

export function sugya(ref: string): Sugya {
  const lines = DAF[ref]?.lines ?? { 1: 'מלתא אגב אורחיה', 2: 'קא משמע לן' }
  const at = order.indexOf(ref)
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
    previous: order[at - 1] ?? null,
    next: order[at + 1] ?? null,
    attribution: [],
  }
}

export const sara: User = {
  id: 5,
  username: 'sara',
  display_name: 'Sara',
  role: 'LEARNER',
  usage: null,
}

/** An anatomy the model wrote, as the server gives it. */
export const written = (status: 'draft' | 'reviewed' = 'draft') => ({
  ref: 'Arakhin 14a',
  model: 'claude-opus-5-5',
  created_at: '2026-12-02T12:00:00Z',
  status,
  corrections: 0,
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
      kind: line === 1 ? 'מימרא' : 'קושיא · מיתיבי',
      who: 'הגמרא',
      title: `כותרת ${line}`,
      short: 'קצר',
      mark: line === 1 ? 'מלתא' : 'קא',
      gloss: `הסבר ${line}`,
      rashi: [],
      tosafot: [],
    })),
    caveats: [],
  },
})

type Handler = (init?: RequestInit) => Promise<Response>

export function serve({
  as = sara,
  notes = [],
  cards = [],
  anatomies = {},
  over = {},
}: {
  as?: User | null
  notes?: Note[]
  cards?: Card[]
  anatomies?: Record<string, unknown>
  over?: Record<string, Handler>
} = {}) {
  const state = { user: as, notes: [...notes], cards: [...cards], next: 100 }
  /** the notes that were written with a name of their request, by it */
  const named = new Map<string, number>()
  /** "METHOD /path": the server does what the next such request asks, and its answer is lost on the way */
  const lost = new Set<string>()
  /** every request, as "METHOD /path?query" */
  const asked: string[] = []
  const sent: Record<string, unknown>[] = []
  const answer = (url: string, init?: RequestInit): Promise<Response> => {
    const [path = '', search = ''] = url.split('?')
    const method = init?.method ?? 'GET'
    const ref = new URLSearchParams(search).get('ref') ?? ''
    const body = (init?.body ? JSON.parse(init.body as string) : {}) as Record<string, never>
    asked.push(`${method} ${url}`)
    if (method !== 'GET') sent.push(body)
    const own = over[`${method} ${path}`]
    if (own) return own(init)
    if (path === '/api/status')
      return json({
        closed: false,
        until: null,
        reason: null,
        reason_he: null,
        source: 'hebcal',
        guest_reading: true,
        signup: true,
        signup_code: false,
        billing: false,
      })
    if (path === '/api/session') {
      state.user = sara
      return json(sara)
    }
    const mine = <T>(xs: T[]) => (state.user ? xs : [])
    if (path === '/api/shas') return json(shas)
    if (path === '/api/works') return json([])
    if (path === '/api/links') return json({ ref, groups: {}, total: 0 })
    if (path === '/api/daf-yomi')
      return json({
        date: '2026-12-24',
        ref: 'Arakhin 14',
        in_library: true,
        open: 'Arakhin 14a',
        url: null,
      })
    if (path === '/api/anatomy')
      return anatomies[ref]
        ? json(anatomies[ref])
        : json({ detail: 'none', reason: 'no_anatomy' }, 404)
    if (path === '/api/sugya')
      return json({
        ...sugya(ref),
        notes: mine(state.notes).filter((n) => n.ref.startsWith(`${ref}:`)),
        saved_steps: mine(state.cards)
          .filter((c) => c.ref.startsWith(`${ref}:`) && c.step != null)
          .map((c) => ({ id: c.id, ref: c.ref, step: c.step })),
      })
    if (!state.user) return json({ detail: 'sign in first', reason: 'sign_in' }, 401)
    if (path === '/api/me') return json(state.user)
    const id = Number(/^\/api\/(?:notes|cards)\/(\d+)/.exec(path)?.[1])
    if (path.startsWith('/api/notes')) {
      if (method === 'GET') return json(state.notes)
      if (method !== 'POST' && !state.notes.some((n) => n.id === id))
        return json({ detail: 'no such note', reason: 'not_found' }, 404)
      if (method === 'DELETE') {
        state.notes = state.notes.filter((n) => n.id !== id)
        return json(null, 204)
      }
      // as the server does: the same request sent again is answered with the note it wrote
      const name = body.request_id as string | undefined
      const before = name && state.notes.find((n) => n.id === named.get(name))
      if (before) return json(before, 201)
      const note: Note = {
        id: method === 'POST' ? state.next++ : id,
        ref: body.ref as unknown as string,
        body: body.body as unknown as string,
        updated_at: '2026-12-24T10:00:00Z',
      }
      if (name) named.set(name, note.id)
      state.notes = [note, ...state.notes.filter((n) => n.id !== note.id)]
      return json(note, method === 'POST' ? 201 : 200)
    }
    if (path.endsWith('/review')) {
      state.cards = state.cards.filter((c) => c.id !== id)
      return json({})
    }
    if (path.startsWith('/api/cards')) {
      if (method === 'GET') return json(state.cards)
      if (method === 'DELETE') {
        state.cards = state.cards.filter((c) => c.id !== id)
        return json(null, 204)
      }
      const made = body as unknown as Card
      if (made.step != null && state.cards.some((c) => c.ref === made.ref && c.step === made.step))
        return json({ detail: 'saved already', reason: 'step_saved' }, 409)
      const card: Card = {
        ...made,
        id: state.next++,
        due: null,
        interval: 0,
        repetitions: 0,
        ease: 2.5,
        origin: made.step == null ? 'manual' : 'anatomy',
        anatomy: made.step != null && anatomies[made.ref.split(':')[0] ?? ''] ? 'draft' : null,
        changed: false,
      }
      state.cards = [...state.cards, card]
      return json(card, 201)
    }
    return json([])
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const response = await answer(url, init)
      if (lost.delete(`${init?.method ?? 'GET'} ${url.split('?')[0]}`))
        throw new TypeError('Failed to fetch')
      return response
    }),
  )
  return { asked, sent, state, lost }
}
