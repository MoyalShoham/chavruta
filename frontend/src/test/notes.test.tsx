import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import { I18nProvider } from '../i18n'
import type { Note } from '../types'
import { json, serve, written } from './daily.server'

const note = (id: number, ref: string, body: string): Note => ({
  id,
  ref,
  body,
  updated_at: '2026-12-20T10:00:00Z',
})
const NOTES = [
  note(4, 'Arakhin 14a:2', 'לשאול את הרב'),
  note(3, 'Berakhot 37b:5', 'למה דווקא חמשת המינים?'),
  note(2, 'Berakhot 37a:1', 'דעת רבן גמליאל'),
  note(1, 'Berakhot 37b:2', 'חביצא: לברר מה זה'),
]

const app = () =>
  render(
    <I18nProvider>
      <App />
    </I18nProvider>,
  )
const at = (path: string) => window.history.replaceState(null, '', path)

let scrolled: string[]
beforeEach(() => {
  scrolled = []
  Element.prototype.scrollIntoView = function () {
    scrolled.push(this.id)
  }
})
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
  at('/')
})

describe('the notes screen', () => {
  it('names each place in Hebrew, by tractate and daf, in the order of the page', async () => {
    serve({ notes: NOTES })
    at('/notes')
    app()
    await screen.findByText('לשאול את הרב')
    const books = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(books).toEqual(['ברכות', 'ערכין'])
    const dapim = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(dapim).toEqual(['ל״ז ע״א', 'ל״ז ע״ב', 'י״ד ע״א'])
    const texts = screen.getAllByRole('listitem').map((li) => li.querySelector('p')?.textContent)
    expect(texts).toEqual([
      'דעת רבן גמליאל',
      'חביצא: לברר מה זה',
      'למה דווקא חמשת המינים?',
      'לשאול את הרב',
    ])
    expect(document.querySelector('main')?.textContent).not.toMatch(/Berakhot|Arakhin/)
  })

  it('finds a note by a word of it, or by its place, and says when there is none', async () => {
    serve({ notes: NOTES })
    at('/notes')
    app()
    const box = await screen.findByRole('searchbox', { name: 'חיפוש בהערות' })
    const left = () => screen.queryAllByRole('listitem').length
    for (const [typed, n] of [
      ['חביצא', 1],
      ['ברכות', 3],
      ['ברכות ל', 3],
      ['ברכות לז ב', 2],
      ['ברכות לז א', 1],
      ['ל״ז ע״ב', 2],
      ['Berakhot 37b', 2],
      ['רבן ברכות', 1],
      ['פסחים', 0],
      ['', 4],
    ] as const) {
      await userEvent.clear(box)
      if (typed) await userEvent.type(box, typed)
      expect(left(), typed).toBe(n)
    }
    await userEvent.type(box, 'פסחים')
    expect(screen.getByText('אין הערה עם המילים האלה.')).toBeInTheDocument()
  })

  it('opens the daf at the line of the note, and Back returns to the same search', async () => {
    serve({ notes: NOTES })
    at('/notes')
    app()
    await userEvent.type(await screen.findByRole('searchbox'), 'ברכות לז ב')
    await userEvent.click(
      await screen.findByRole('button', { name: 'שורה 5, לפתוח בדף: ברכות ל״ז ע״ב' }),
    )
    expect(window.location.pathname).toBe('/daf/Berakhot_37b%3A5')
    await waitFor(() => expect(scrolled.at(-1)).toBe('Berakhot 37b:5'))
    const line = document.getElementById('Berakhot 37b:5')
    expect(line).toHaveFocus()
    expect(line).toHaveClass('came')
    window.history.back()
    expect(await screen.findByRole('searchbox')).toHaveValue('ברכות לז ב')
    const opened = await screen.findByRole('button', { name: /^שורה 5/ })
    await waitFor(() => expect(opened).toHaveFocus())
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(window.history.state).toBeNull()
  })

  it('opens at the line from its address, and starts the next daf at its beginning', async () => {
    serve()
    at('/daf/Berakhot_37b%3A5')
    app()
    await waitFor(() => expect(scrolled.at(-1)).toBe('Berakhot 37b:5'))
    await userEvent.click(await screen.findByRole('button', { name: 'העמוד הבא' }))
    await waitFor(() => expect(window.location.pathname).toBe('/daf/Berakhot_38a'))
    await waitFor(() => expect(scrolled.at(-1)).toBe('daf-top'))
    expect(document.querySelector('.came')).toBeNull()
  })

  it('keeps the line in view while the page fills in, until the learner touches it', async () => {
    for (const touched of [false, true]) {
      scrolled = []
      let arrive: () => void = () => undefined
      const late = new Promise<void>((done) => (arrive = done))
      serve({ over: { 'GET /api/anatomy': () => late.then(() => json(written())) } })
      at('/daf/Arakhin_14a%3A2')
      app()
      await waitFor(() => expect(scrolled.at(-1)).toBe('Arakhin 14a:2'))
      if (touched) await userEvent.click(document.body)
      const times = scrolled.length
      arrive()
      await screen.findByText('שם הסוגיה')
      expect(scrolled.slice(times)).toEqual(touched ? [] : ['Arakhin 14a:2'])
      cleanup()
    }
  })

  it('starts at its top, however far down the daf was', async () => {
    serve({ notes: NOTES })
    at('/daf/Berakhot_37b')
    app()
    await screen.findByRole('combobox', { name: /דף/ })
    document.documentElement.scrollTop = 4000
    const nav = within(screen.getByRole('navigation', { name: 'main' }))
    await userEvent.click(nav.getByRole('button', { name: 'סוגיה' })) // where they are: nothing moves
    expect(document.documentElement.scrollTop).toBe(4000)
    await userEvent.click(nav.getByRole('button', { name: 'הערות' }))
    expect(document.documentElement.scrollTop).toBe(0)
  })

  it('says what notes are for while there are none', async () => {
    serve()
    at('/notes')
    app()
    expect(await screen.findByText('עדיין אין הערות.')).toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).toBeNull()
  })
})

describe('a note', () => {
  const open = async () => {
    const server = serve({ notes: NOTES })
    at('/notes')
    app()
    await screen.findByText('לשאול את הרב')
    return server
  }

  it('is changed in place, by keyboard, and cancelling leaves it as it was', async () => {
    const { state, asked } = await open()
    const prompted = vi.spyOn(window, 'prompt')
    const edit = () => screen.getByRole('button', { name: 'עריכה: ערכין י״ד ע״א, שורה 2' })
    edit().focus()
    await userEvent.keyboard('{Enter}')
    const box = () => screen.getByRole('textbox', { name: 'עריכה: ערכין י״ד ע״א, שורה 2' })
    expect(box()).toHaveFocus()
    await userEvent.type(box(), ' מחר')
    await userEvent.click(screen.getByRole('button', { name: 'ביטול' }))
    expect(screen.getByText('לשאול את הרב')).toBeInTheDocument()
    expect(edit()).toHaveFocus()
    expect(asked.some((a) => a.startsWith('PUT'))).toBe(false)

    await userEvent.keyboard('{Enter}')
    await userEvent.type(box(), ' ביום ראשון')
    await userEvent.click(screen.getByRole('button', { name: 'שמירה' }))
    // the words are already in the box they were typed in: it is saved once its buttons are back
    await waitFor(() => expect(edit()).toHaveFocus())
    expect(screen.getByText('לשאול את הרב ביום ראשון')).toBeInTheDocument()
    expect(state.notes.find((n) => n.id === 4)?.body).toBe('לשאול את הרב ביום ראשון')
    expect(prompted).not.toHaveBeenCalled()
    // an empty note is not a note: there is a button for deleting
    await userEvent.click(edit())
    await userEvent.clear(box())
    expect(screen.getByRole('button', { name: 'שמירה' })).toBeDisabled()
  })

  it('is deleted at once, with a way back that stays as long as the page', async () => {
    const { state } = await open()
    const confirmed = vi.spyOn(window, 'confirm')
    await userEvent.click(screen.getByRole('button', { name: 'מחיקה: ברכות ל״ז ע״א, שורה 1' }))
    expect(await screen.findByText('ההערה נמחקה.')).toBeInTheDocument()
    expect(state.notes.map((n) => n.id)).toEqual([4, 3, 1])
    expect(document.querySelector('.count')).toHaveTextContent('3')
    const back = screen.getByRole('button', { name: 'להחזיר אותה' })
    expect(back).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByText('דעת רבן גמליאל')).toBeInTheDocument()
    expect(state.notes[0]).toMatchObject({ ref: 'Berakhot 37a:1', body: 'דעת רבן גמליאל' })
    expect(document.querySelector('.count')).toHaveTextContent('4')
    // what came back is a note like any other: it can be changed, and deleted again
    await userEvent.click(screen.getByRole('button', { name: 'מחיקה: ברכות ל״ז ע״א, שורה 1' }))
    await screen.findByText('ההערה נמחקה.')
    expect(state.notes).toHaveLength(3)
    expect(confirmed).not.toHaveBeenCalled()
  })

  it('stays, with the reason, when the server could not change it', async () => {
    serve({
      notes: NOTES,
      over: {
        'DELETE /api/notes/4': () => json({ detail: 'x' }, 500),
        'PUT /api/notes/4': () => json({ detail: 'x' }, 500),
      },
    })
    at('/notes')
    app()
    await userEvent.click(
      await screen.findByRole('button', { name: 'מחיקה: ערכין י״ד ע״א, שורה 2' }),
    )
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByText('לשאול את הרב')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'עריכה: ערכין י״ד ע״א, שורה 2' }))
    await userEvent.type(screen.getByRole('textbox', { name: /^עריכה/ }), '!')
    await userEvent.click(screen.getByRole('button', { name: 'שמירה' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    // what they wrote is still there to be sent again
    expect(screen.getByRole('textbox', { name: /^עריכה/ })).toHaveValue('לשאול את הרב!')
  })

  it('is written, changed and taken back on the daf itself', async () => {
    const { state } = serve()
    at('/daf/Arakhin_14a')
    app()
    const line = within((await screen.findByText(/מלתא/)).closest('article')!)
    await userEvent.click(line.getByRole('button', { name: /הערה/ }))
    expect(line.getByRole('textbox')).toHaveFocus()
    await userEvent.keyboard('לחזור לזה')
    await userEvent.click(line.getByRole('button', { name: 'שמירה' }))
    await userEvent.click(await line.findByRole('button', { name: 'מחיקה: ערכין י״ד ע״א, שורה 1' }))
    await userEvent.click(await line.findByRole('button', { name: 'להחזיר אותה' }))
    expect(await line.findByText('לחזור לזה')).toBeInTheDocument()
    expect(state.notes.map((n) => [n.ref, n.body])).toEqual([['Arakhin 14a:1', 'לחזור לזה']])
  })
})

describe('places in the study plan', () => {
  it('are in Hebrew for a Hebrew reader and in English for an English one', async () => {
    const over = {
      'GET /api/plans': () =>
        json([{ id: 1, title: 'Berakhot, 2 a day', kind: 'work', work: 'Berakhot', per_day: 2 }]),
      'GET /api/plans/1/today': () =>
        json({
          units: [{ ref: 'Berakhot 37b', done: false, in_library: true }],
          done: 0,
          total: 126,
        }),
    }
    serve({ over })
    at('/study')
    app()
    expect(await screen.findByText('ברכות, 2 ביום')).toBeInTheDocument()
    expect(await screen.findByText('ברכות ל״ז ע״ב')).toBeInTheDocument()
    expect(screen.getByText('ערכין י״ד')).toBeInTheDocument()
    expect(document.querySelector('main')?.textContent).not.toMatch(/Berakhot|Arakhin/)
    cleanup()
    localStorage.setItem('chavruta-lang', 'en')
    serve({ over })
    app()
    expect(await screen.findByText('Berakhot, 2 a day')).toBeInTheDocument()
    expect(await screen.findByText('Berakhot 37b')).toBeInTheDocument()
  })
})
