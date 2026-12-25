import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import { I18nProvider } from '../i18n'
import { add, change, merge, type Kept } from '../notes'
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

const remove = (place: string) => screen.findByRole('button', { name: `מחיקה: ${place}` })
const bringBack = () => screen.findByRole('button', { name: 'להחזיר אותה' })

describe('a note and the search', () => {
  const box = () => screen.getByRole('searchbox')
  const rows = () => screen.queryAllByRole('listitem').length

  it('is still deleted, with its way back, after a search hid it', async () => {
    const { state } = serve({ notes: NOTES })
    at('/notes')
    app()
    await userEvent.click(await remove('ברכות ל״ז ע״א, שורה 1'))
    await bringBack()
    await userEvent.type(box(), 'ערכין')
    expect(rows()).toBe(1)
    expect(screen.queryByText('ההערה נמחקה.')).toBeNull()
    await userEvent.clear(box())
    expect(rows()).toBe(4)
    expect(screen.queryByText('דעת רבן גמליאל')).toBeNull()
    expect(screen.getByText('ההערה נמחקה.')).toBeInTheDocument()
    await userEvent.click(await bringBack())
    expect(await screen.findByText('דעת רבן גמליאל')).toBeInTheDocument()
    expect(state.notes.map((n) => n.body).sort()).toEqual(NOTES.map((n) => n.body).sort())
  })

  it('leaves the keyboard in the search when the answer to the deletion comes later', async () => {
    let arrive: () => void = () => undefined
    const late = new Promise<void>((done) => (arrive = done))
    serve({ notes: NOTES, over: { 'DELETE /api/notes/2': () => late.then(() => json(null, 204)) } })
    at('/notes')
    app()
    await userEvent.click(await remove('ברכות ל״ז ע״א, שורה 1'))
    await userEvent.type(box(), 'ברכות')
    arrive()
    await bringBack()
    expect(box()).toHaveFocus()
    await userEvent.type(box(), ' לז ב')
    expect(box()).toHaveValue('ברכות לז ב')
  })

  it('stays, with what is being written in it, whatever is searched for', async () => {
    const { state } = serve({ notes: NOTES })
    at('/notes')
    app()
    const edit = 'עריכה: ברכות ל״ז ע״ב, שורה 2'
    await userEvent.click(await screen.findByRole('button', { name: edit }))
    await userEvent.type(screen.getByRole('textbox', { name: edit }), ', ולשאול')
    await userEvent.type(box(), 'ערכין')
    expect(rows()).toBe(2)
    expect(screen.getByRole('textbox', { name: edit })).toHaveValue('חביצא: לברר מה זה, ולשאול')
    // the one that was found is what the search says it found
    expect(document.querySelector('.notes-screen [role="status"]')).toHaveTextContent(
      'נמצאה הערה אחת',
    )
    await userEvent.type(box(), ' פסחים')
    expect(screen.getByText('אין הערה עם המילים האלה.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: edit })).toHaveValue('חביצא: לברר מה זה, ולשאול')
    // once it is saved it does not leave from under the keyboard, until something else is searched for
    await userEvent.click(screen.getByRole('button', { name: 'שמירה' }))
    await waitFor(() => expect(screen.getByRole('button', { name: edit })).toHaveFocus())
    expect(state.notes.find((n) => n.id === 1)?.body).toBe('חביצא: לברר מה זה, ולשאול')
    await userEvent.type(box(), '!')
    expect(rows()).toBe(0)
  })
})

describe('when the answer of the server is lost on the way', () => {
  const again = () => screen.findByRole('button', { name: /לנסות שוב/ })

  it('a note that was deleted is deleted, when it is tried again', async () => {
    const { state, lost } = serve({ notes: NOTES })
    at('/notes')
    app()
    lost.add('DELETE /api/notes/2')
    await userEvent.click(await remove('ברכות ל״ז ע״א, שורה 1'))
    const retry = await again()
    expect(state.notes).toHaveLength(3)
    await userEvent.click(retry)
    expect(await screen.findByText('ההערה נמחקה.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    await userEvent.click(await bringBack())
    expect(await screen.findByText('דעת רבן גמליאל')).toBeInTheDocument()
    expect(state.notes).toHaveLength(4)
  })

  it('a note is brought back once, however many times it is tried, also after a search', async () => {
    const { state, lost } = serve({ notes: NOTES })
    at('/notes')
    app()
    await userEvent.click(await remove('ברכות ל״ז ע״א, שורה 1'))
    lost.add('POST /api/notes')
    await userEvent.click(await bringBack())
    await again()
    lost.add('POST /api/notes')
    await userEvent.click(await again())
    await waitFor(() => expect(lost.size).toBe(0))
    await userEvent.type(screen.getByRole('searchbox'), 'ערכין')
    await userEvent.clear(screen.getByRole('searchbox'))
    await userEvent.click(await bringBack())
    expect(await screen.findByText('דעת רבן גמליאל')).toBeInTheDocument()
    expect(state.notes.filter((n) => n.ref === 'Berakhot 37a:1')).toHaveLength(1)
    // deleted again, it is another request that brings it back
    await userEvent.click(await remove('ברכות ל״ז ע״א, שורה 1'))
    await userEvent.click(await bringBack())
    expect(await screen.findByText('דעת רבן גמליאל')).toBeInTheDocument()
    expect(state.notes.filter((n) => n.ref === 'Berakhot 37a:1')).toHaveLength(1)
  })

  it('a new note is written once; other words are another note', async () => {
    const { state, lost } = serve()
    at('/daf/Arakhin_14a')
    app()
    const line = within((await screen.findByText(/מלתא/)).closest('article')!)
    const write = async (text: string) => {
      await userEvent.click(line.getByRole('button', { name: /הערה$/ }))
      await userEvent.type(line.getByRole('textbox'), text)
      await userEvent.click(line.getByRole('button', { name: 'שמירה' }))
    }
    lost.add('POST /api/notes')
    await write('לחזור לזה')
    await userEvent.click(await again())
    expect(await line.findByText('לחזור לזה')).toBeInTheDocument()
    expect(state.notes).toHaveLength(1)
    await write('לחזור לזה') // the same words on purpose
    await waitFor(() => expect(state.notes).toHaveLength(2))
    expect(await line.findAllByText('לחזור לזה')).toHaveLength(2)
  })
})

describe('a note that was deleted on the daf', () => {
  const open = async () => {
    const server = serve({
      notes: [
        note(5, 'Arakhin 14a:1', 'הראשונה'),
        note(6, 'Arakhin 14a:1', 'השנייה'),
        note(7, 'Arakhin 14a:2', 'בשורה אחרת'),
      ],
      anatomies: { 'Arakhin 14a': written() },
    })
    at('/daf/Arakhin_14a')
    app()
    await screen.findByText('הראשונה')
    const line = (n: number) => within(document.getElementById(`Arakhin 14a:${n}`)!)
    await userEvent.click(line(1).getAllByRole('button', { name: /^מחיקה/ })[0]!)
    await line(1).findByText('ההערה נמחקה.')
    return { ...server, line }
  }

  it('can be brought back after another one was saved, and after the daf was read again', async () => {
    const { state, asked, line } = await open()
    await userEvent.click(line(1).getByRole('button', { name: 'הוספת הערה' }))
    await userEvent.type(line(1).getByRole('textbox'), 'חדשה')
    await userEvent.click(line(1).getByRole('button', { name: 'שמירה' }))
    expect(await line(1).findByText('חדשה')).toBeInTheDocument()
    expect(line(1).getByText('ההערה נמחקה.')).toBeInTheDocument()

    // a step that was saved from another tab has the daf read again; a note from there comes with it
    state.cards = [{ ref: 'Arakhin 14a:1', step: 0, id: 50 } as (typeof state.cards)[number]]
    state.notes = [note(60, 'Arakhin 14a:2', 'מלשונית אחרת'), ...state.notes]
    const readings = () => asked.filter((a) => a.startsWith('GET /api/sugya')).length
    const before = readings()
    await userEvent.click(await screen.findByRole('button', { name: 'שמירה לחזרה' }))
    const form = screen.getByRole('textbox', { name: 'שאלה' }).closest('form')!
    await userEvent.click(within(form).getByRole('button', { name: 'שמירה' }))
    expect(await line(2).findByText('מלשונית אחרת')).toBeInTheDocument()
    expect(readings()).toBe(before + 1)
    expect(line(1).getByText('ההערה נמחקה.')).toBeInTheDocument()

    await userEvent.click(line(1).getByRole('button', { name: 'להחזיר אותה' }))
    expect(await line(1).findByText('הראשונה')).toBeInTheDocument()
    const texts = ['חדשה', 'הראשונה', 'השנייה']
    for (const text of texts) expect(line(1).getAllByText(text)).toHaveLength(1)
    expect(state.notes.map((n) => n.body).sort()).toEqual(
      [...texts, 'בשורה אחרת', 'מלשונית אחרת'].sort(),
    )
  })

  it('is gone for good once the page is left', async () => {
    const { line } = await open()
    await userEvent.click(screen.getByRole('button', { name: 'העמוד הבא' }))
    await waitFor(() => expect(document.getElementById('Arakhin 14b:1')).not.toBeNull())
    await userEvent.click(screen.getByRole('button', { name: 'העמוד הקודם' }))
    expect(await screen.findByText('השנייה')).toBeInTheDocument()
    expect(line(1).queryByText('ההערה נמחקה.')).toBeNull()
  })
})

describe('the notes of a daf that is read again', () => {
  const [a, b, c] = [note(1, 'x', 'a'), note(2, 'x', 'b'), note(3, 'x', 'c')]

  it('are as the server has them, and the deleted ones stay in their place', () => {
    const all = change(merge([], [a, b, c], 1), 2, { deleted: true, at: 1 })
    const now = merge(all, [note(4, 'x', 'new'), { ...c, body: 'c!' }], 2)
    expect(now.map((k) => [k.note.body, k.deleted])).toEqual([
      ['new', false],
      ['b', true], // 1 was deleted somewhere else
      ['c!', false],
    ])
  })

  it('are not put back by an answer that is older than what was done here', () => {
    let all = merge([], [a, b, c], 1)
    all = change(all, 1, { deleted: true, at: 2 })
    all = change(all, 1, { deleted: false, note: note(9, 'x', 'a'), at: 2 })
    all = change(all, 2, { note: { ...b, body: 'b!' }, at: 2 })
    all = add(change(all, 3, { deleted: true, at: 2 }), note(10, 'x', 'new'), 2)
    const bodies = (kept: Kept[]) => kept.map((k) => (k.deleted ? '-' : k.note.body))
    expect(bodies(merge(all, [a, b, c], 2))).toEqual(['new', 'a', 'b!', '-'])
    // the reading after it knows all of that, and what was changed since in another tab
    const later = [note(10, 'x', 'new!'), note(9, 'x', 'a'), { ...b, body: 'b!!' }]
    expect(bodies(merge(all, later, 3))).toEqual(['new!', 'a', 'b!!', '-'])
  })

  it('are not there twice when the one that was brought back was read before its answer came', () => {
    const all = change(merge([], [a, b], 1), 1, { deleted: true, at: 1 })
    const read = merge(all, [note(9, 'x', 'a'), b], 2)
    expect(read.map((k) => k.note.id)).toEqual([9, 1, 2])
    const back = change(read, 1, { deleted: false, note: note(9, 'x', 'a'), at: 2 })
    expect(back.map((k) => [k.key, k.note.id])).toEqual([
      [1, 9],
      [2, 2],
    ])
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
