import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { anatomies } from '../anatomy'
import { berakhot37b } from '../anatomy/berakhot37b'
import { BACK_MAX, cardOf, FRONT_MAX } from '../anatomy/card'
import { fromApi, type AnatomyResponse } from '../anatomy/generated'
import { MOVES, type MoveType } from '../anatomy/moves'
import { App } from '../App'
import { I18nProvider } from '../i18n'
import type { Card } from '../types'
import { json, serve, written } from './daily.server'

const app = () =>
  render(
    <I18nProvider>
      <App />
    </I18nProvider>,
  )
const at = (path: string) => window.history.replaceState(null, '', path)
const detail = () => within(document.getElementById('an-now')!)
const saveButton = () => screen.findByRole('button', { name: 'שמירה לחזרה' })
const tab = async (name: string) =>
  userEvent.click(
    within(screen.getByRole('navigation', { name: 'main' })).getByRole('button', { name }),
  )

const card = (over: Partial<Card>): Card => ({
  id: 1,
  ref: 'Berakhot 37b:6',
  front: 'חזית',
  back: 'גב',
  due: null,
  interval: 0,
  repetitions: 0,
  ease: 2.5,
  origin: 'anatomy',
  step: 1,
  anatomy: null,
  changed: false,
  ...over,
})

let scrolled: string[]
beforeEach(() => {
  scrolled = []
  Element.prototype.scrollIntoView = function () {
    scrolled.push(this.id)
  }
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
  at('/')
})

describe('the card of a step', () => {
  it('asks by the title, the speaker and the move, and answers in the words of the step', () => {
    const [, proof, challenge] = berakhot37b.steps
    expect(cardOf(berakhot37b, proof!)).toEqual({
      front: 'ראיה מן המנחות\nרב יוסף · ראיה\nמה הראיה?',
      back: `${proof!.gloss}\n״${proof!.mark}״ (ברכות ל״ז ע״ב, שורה 6)`,
    })
    expect(cardOf(berakhot37b, challenge!).front).toMatch(/\nאביי · קושיא\nמה הקושיא\?$/)
  })

  it('has nothing in it that the step does not say, in every anatomy of the app', () => {
    const asked = new Set<string>()
    const all = [...anatomies, fromApi(written() as AnatomyResponse)]
    for (const a of all)
      for (const s of a.steps) {
        const { front, back } = cardOf(a, s)
        const [title, by, question, ...more] = front.split('\n')
        expect([title, by, more]).toEqual([s.title, `${s.who} · ${s.kind}`, []])
        asked.add(question!)
        expect(back.startsWith(`${s.gloss}\n״${s.mark}״ (`)).toBe(true)
        expect(back).toMatch(new RegExp(`שורה ${s.line}\\)$`))
        expect(front.length).toBeLessThanOrEqual(FRONT_MAX)
        expect(back.length).toBeLessThanOrEqual(BACK_MAX)
      }
    // the only words that are not the step's: a fixed question for each type of move
    expect(asked.size).toBeGreaterThan(3)
    for (const q of asked)
      expect(q).toMatch(/^מה (נאמר (כאן|במקור הזה)|ה(שאלה|קושיא|דחייה|תירוץ|ראיה|מסקנה))\?$/)
  })

  it('asks about the type of each move, and about none where a term has none', () => {
    const asked = (kind: string) =>
      cardOf(berakhot37b, { ...berakhot37b.steps[0]!, kind })
        .front.split('\n')
        .at(-1)
    const by: Record<MoveType, string> = {
      source: 'מה נאמר במקור הזה?',
      statement: 'מה נאמר כאן?',
      question: 'מה השאלה?',
      challenge: 'מה הקושיא?',
      rejection: 'מה הדחייה?',
      answer: 'מה התירוץ?',
      proof: 'מה הראיה?',
      ruling: 'מה המסקנה?',
    }
    // a possibility is not the question itself, and a teiku has no conclusion
    const other = ['אפשרות', 'תיקו']
    for (const move of MOVES)
      for (const term of move.terms)
        expect(asked(term), term).toBe(other.includes(term) ? 'מה נאמר כאן?' : by[move.id])
    expect(asked('קושיא · מיתיבי')).toBe(by.challenge)
    expect(asked('אפשרות שנייה')).toBe('מה נאמר כאן?')
    for (const none of ['דיוק', 'סברא', 'שיטה', 'וכי תימא', 'הלכה למשה מסיני', ''])
      expect(asked(none), none).toBe('מה נאמר כאן?')
  })

  it('never cuts a quotation: where it does not fit, the short one takes its place', () => {
    const step = { ...berakhot37b.steps[0]!, mark: 'א'.repeat(BACK_MAX) }
    const { back } = cardOf(berakhot37b, step)
    expect(back).toContain(`״${step.short}״`)
    expect(back.length).toBeLessThanOrEqual(BACK_MAX)
  })
})

describe('saving a step for review', () => {
  it('saves it as the learner changed it, says so, and asks no model', async () => {
    const { asked, sent, state } = serve()
    at('/daf/Berakhot_37b?step=2')
    app()
    await userEvent.click(await saveButton())
    const front = detail().getByRole('textbox', { name: 'שאלה' })
    const back = detail().getByRole('textbox', { name: 'תשובה' })
    const made = cardOf(berakhot37b, berakhot37b.steps[1]!)
    expect(front).toHaveFocus()
    expect(front).toHaveValue(made.front)
    expect(back).toHaveValue(made.back)
    // written by hand: nothing to say about a draft
    expect(detail().queryByText(/טיוטה/)).toBeNull()
    await userEvent.type(front, ' ומי שואל?')
    await userEvent.click(detail().getByRole('button', { name: 'שמירה' }))
    const says = await detail().findByText('השלב שמור לחזרה. הכרטיס מחכה במסך הלימוד היומי.')
    expect(says.parentElement).toHaveFocus()
    expect(sent).toEqual([
      { ref: 'Berakhot 37b:6', step: 1, front: `${made.front} ומי שואל?`, back: made.back },
    ])
    expect(asked.filter((a) => a.startsWith('POST'))).toEqual(['POST /api/cards'])

    // it is known on the other steps, and after coming back to the daf
    await userEvent.click(document.getElementById('an-step-2')!)
    expect(await saveButton()).toBeInTheDocument()
    await tab('הערות')
    await tab('סוגיה')
    await saveButton()
    await userEvent.click(document.getElementById('an-step-1')!)
    expect(detail().getByText(/השלב שמור לחזרה/)).toBeInTheDocument()

    await userEvent.click(detail().getByRole('button', { name: 'להסיר מהחזרה' }))
    expect(await saveButton()).toHaveFocus()
    expect(state.cards).toEqual([])
  })

  it('closes with nothing saved, back on its button', async () => {
    const { sent } = serve()
    at('/daf/Berakhot_37b')
    app()
    await userEvent.click(await saveButton())
    await userEvent.clear(detail().getByRole('textbox', { name: 'שאלה' }))
    expect(detail().getByRole('button', { name: 'שמירה' })).toBeDisabled()
    await userEvent.click(detail().getByRole('button', { name: 'ביטול' }))
    expect(await saveButton()).toHaveFocus()
    expect(sent).toEqual([])
  })

  it('says that a step was already saved, on another device', async () => {
    const { state } = serve()
    at('/daf/Berakhot_37b?step=2')
    app()
    await userEvent.click(await saveButton())
    state.cards.push(card({}))
    await userEvent.click(detail().getByRole('button', { name: 'שמירה' }))
    expect(await detail().findByText('השלב הזה כבר שמור לחזרה.')).toBeInTheDocument()
    expect(await detail().findByText(/הכרטיס מחכה במסך הלימוד היומי/)).toBeInTheDocument()
    expect(state.cards).toHaveLength(1)
  })

  it('says of an anatomy that Claude wrote that it is a draft, until it is checked', async () => {
    for (const status of ['draft', 'reviewed'] as const) {
      serve({ anatomies: { 'Arakhin 14a': written(status) } })
      at('/daf/Arakhin_14a')
      const { unmount } = app()
      await screen.findByText('שם הסוגיה')
      await userEvent.click(await saveButton())
      const notice = detail().queryByText(/מתוך טיוטה ש-Claude כתב/)
      if (status === 'draft') expect(notice).toBeInTheDocument()
      else expect(notice).toBeNull()
      unmount()
    }
  })

  it('takes an account, and comes back to the same step after signing in', async () => {
    const { asked } = serve({ as: null })
    at('/daf/Berakhot_37b?step=3')
    app()
    await userEvent.click(await saveButton())
    expect(detail().getByText(/כרטיסי חזרה .*צריך להיכנס לחשבון/)).toBeInTheDocument()
    await userEvent.click(detail().getByRole('button', { name: /כניסה/ }))
    const dialog = within(await screen.findByRole('dialog'))
    await userEvent.type(dialog.getByLabelText('שם משתמש'), 'sara')
    await userEvent.type(dialog.getByLabelText('סיסמה'), 'long enough')
    await userEvent.click(dialog.getByRole('button', { name: 'כניסה' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(window.location.search).toBe('?step=3')
    await userEvent.click(await saveButton())
    expect(detail().getByRole('textbox', { name: 'שאלה' })).toHaveValue(
      cardOf(berakhot37b, berakhot37b.steps[2]!).front,
    )
    expect(asked).not.toContain('POST /api/cards')
  })

  it('stops a sugya that plays, so the card is not taken away while it is written', async () => {
    serve()
    at('/daf/Berakhot_37b')
    app()
    await saveButton()
    await userEvent.click(screen.getByRole('button', { name: 'נגנו את הסוגיה' }))
    const player = within(await screen.findByRole('complementary', { name: 'הסוגיה מתנגנת' }))
    expect(player.getByRole('button', { name: 'השהיה' })).toBeInTheDocument()
    await userEvent.click(await saveButton())
    expect(player.queryByRole('button', { name: 'השהיה' })).toBeNull()
  })
})

describe('reviewing a card from a step', () => {
  it('shows its place in Hebrew and opens the step it came from', async () => {
    serve({ cards: [card({})] })
    at('/study')
    app()
    expect(await screen.findByText('ברכות ל״ז ע״ב, שורה 6')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'לפתוח את השלב בדף' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'הצגת התשובה' }))
    expect(screen.queryByText(/טיוטה/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'לפתוח את השלב בדף' }))
    expect(`${window.location.pathname}${window.location.search}`).toBe('/daf/Berakhot_37b?step=2')
    await waitFor(() => expect(scrolled.at(-1)).toBe('an-now'))
    expect(document.getElementById('an-now')).toHaveFocus()
    expect(detail().getByRole('heading', { name: berakhot37b.steps[1]!.title })).toBeInTheDocument()
  })

  it('opens a written anatomy at the step too, once it arrives', async () => {
    serve({
      cards: [card({ ref: 'Arakhin 14a:2', anatomy: 'draft' })],
      anatomies: { 'Arakhin 14a': written() },
    })
    at('/study')
    app()
    await userEvent.click(await screen.findByRole('button', { name: 'הצגת התשובה' }))
    await userEvent.click(screen.getByRole('button', { name: 'לפתוח את השלב בדף' }))
    await waitFor(() => expect(scrolled.at(-1)).toBe('an-now'))
    expect(detail().getByRole('heading', { name: 'כותרת 2' })).toBeInTheDocument()
  })

  it.each([
    ['draft', false, true, false],
    ['draft', true, true, true],
    [null, false, true, false], // the server holds it no more, so no one can say it was checked
    ['reviewed', false, false, false],
    ['reviewed', true, false, true],
  ] as const)('of an anatomy that is %s, changed: %s', async (anatomy, changed, draft, since) => {
    serve({ cards: [card({ ref: 'Arakhin 14a:2', anatomy, changed })] })
    at('/study')
    app()
    await screen.findByText('חזית')
    expect(screen.queryAllByText(/מתוך טיוטה ש-Claude כתב/)).toHaveLength(draft ? 1 : 0)
    expect(screen.queryAllByText(/השלב הזה השתנה מאז שנשמר/)).toHaveLength(since ? 1 : 0)
  })

  it('opens another card at its line, and says nothing of anatomies', async () => {
    serve({ cards: [card({ ref: 'Arakhin 14a:1', origin: 'manual', step: null })] })
    at('/study')
    app()
    await userEvent.click(await screen.findByRole('button', { name: 'הצגת התשובה' }))
    expect(screen.queryByText(/טיוטה/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'לפתוח בדף' }))
    await waitFor(() => expect(scrolled.at(-1)).toBe('Arakhin 14a:1'))
  })
})

describe('the cards that are due', () => {
  it('goes from card to card by keyboard, and says what to do when there are none', async () => {
    let read: () => void = () => undefined
    const first = new Promise<void>((done) => (read = done))
    const cards = [card({ step: null, front: 'ראשון' }), card({ id: 2, step: null, front: 'שני' })]
    serve({ cards })
    vi.stubGlobal(
      'fetch',
      ((plain) => (url: string, init?: RequestInit) =>
        url.startsWith('/api/cards?') ? first.then(() => plain(url, init)) : plain(url, init))(
        fetch,
      ),
    )
    at('/study')
    app()
    await screen.findByText('ערכין י״ד')
    // nothing is said of the cards before they are known
    expect(screen.queryByText('אין כרטיסים לחזרה היום.')).toBeNull()
    read()
    await screen.findByText('ראשון')
    screen.getByRole('button', { name: 'הצגת התשובה' }).focus()
    await userEvent.keyboard('{Enter}')
    const face = screen.getByText('ראשון').closest('.face')
    expect(face).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'שוב' })).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect((await screen.findByText('שני')).closest('.face')).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'הצגת התשובה' }))
    await userEvent.click(screen.getByRole('button', { name: 'קל' }))
    expect(await screen.findByText('אין כרטיסים לחזרה היום.')).toBeInTheDocument()
    expect(screen.getByText(/אפשר לשמור לחזרה כל שלב/)).toBeInTheDocument()
  })
})

describe('a session on a phone, from the daf to the next day', () => {
  it('goes to a daf, enlarges it, writes a note, saves a step, reviews it and finds the note', async () => {
    const { state, asked } = serve()
    at('/daf/Arakhin_14a')
    app()
    await userEvent.type(await screen.findByRole('combobox', { name: /דף/ }), 'ברכות לז ב{Enter}')
    await waitFor(() => expect(window.location.pathname).toBe('/daf/Berakhot_37b'))
    await saveButton()

    await userEvent.click(screen.getByRole('button', { name: /גודל/ }))
    await userEvent.click(screen.getByRole('radio', { name: /הכי גדול/ }))
    expect(document.documentElement.dataset.size).toBe('largest')
    await userEvent.keyboard('{Escape}')

    const line = within(document.getElementById('Berakhot 37b:5')!)
    await userEvent.click(line.getByRole('button', { name: /הערה/ }))
    await userEvent.type(line.getByRole('textbox'), 'לברר מה זה חביצא')
    await userEvent.click(line.getByRole('button', { name: 'שמירה' }))
    await line.findByText('לברר מה זה חביצא')

    await userEvent.click(await saveButton())
    await userEvent.click(detail().getByRole('button', { name: 'שמירה' }))
    await detail().findByText(/השלב שמור לחזרה/)

    await tab('לימוד יומי')
    await userEvent.click(await screen.findByRole('button', { name: 'הצגת התשובה' }))
    expect(screen.getByText(/ברכות ל״ז ע״ב, שורה 5\)/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'טוב' }))
    expect(await screen.findByText('אין כרטיסים לחזרה היום.')).toBeInTheDocument()

    await tab('הערות')
    await userEvent.type(await screen.findByRole('searchbox'), 'חביצא')
    await userEvent.click(screen.getByRole('button', { name: /שורה 5, לפתוח בדף/ }))
    await waitFor(() => expect(document.getElementById('Berakhot 37b:5')).toHaveFocus())
    expect(document.documentElement.dataset.size).toBe('largest')
    expect(state.notes).toHaveLength(1)
    // nothing on the way asked the model
    expect(asked.filter((a) => a.startsWith('POST') && !/notes|cards/.test(a))).toEqual([])
    expect(asked.some((a) => /suggest|ask|explain/.test(a))).toBe(false)
  })
})

it('keeps the words of a card when the server could not save it', async () => {
  serve({ over: { 'POST /api/cards': () => json({ detail: 'x' }, 503) } })
  at('/daf/Berakhot_37b')
  app()
  await userEvent.click(await saveButton())
  await userEvent.type(detail().getByRole('textbox', { name: 'שאלה' }), '!!')
  await userEvent.click(detail().getByRole('button', { name: 'שמירה' }))
  expect(await detail().findByRole('alert')).toBeInTheDocument()
  expect(
    (detail().getByRole('textbox', { name: 'שאלה' }) as HTMLTextAreaElement).value.endsWith('!!'),
  ).toBe(true)
})
