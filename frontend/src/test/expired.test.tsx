import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { berakhot37b } from '../anatomy/berakhot37b'
import { App } from '../App'
import { I18nProvider } from '../i18n'
import type { Card, Note, User } from '../types'
import { sara, serve } from './daily.server'

/* The session ends while notes and cards are being used: what was pressed goes on once the same person is
   back, and nothing of theirs is there for anyone else. */

const NOTE: Note = {
  id: 1,
  ref: 'Berakhot 37b:2',
  body: 'חביצא: לברר מה זה',
  updated_at: '2026-12-20T10:00:00Z',
}
const step = berakhot37b.steps[0]!
const CARD: Card = {
  id: 8,
  ref: `Berakhot 37b:${step.line}`,
  front: 'חזית',
  back: 'גב',
  due: null,
  interval: 0,
  repetitions: 0,
  ease: 2.5,
  origin: 'anatomy',
  step: 0,
  anatomy: null,
  changed: false,
}

const at = (path: string) => window.history.replaceState(null, '', path)
const app = () =>
  render(
    <I18nProvider>
      <App />
    </I18nProvider>,
  )
const lookAgain = () => act(() => void document.dispatchEvent(new Event('visibilitychange')))
const settled = () => act(() => new Promise((r) => setTimeout(r, 30)))
const button = (name: string | RegExp) => screen.findByRole('button', { name })

async function signIn() {
  const dialog = await screen.findByRole('dialog', { name: 'כניסה' })
  const box = within(dialog)
  await userEvent.clear(box.getByLabelText('שם משתמש'))
  await userEvent.type(box.getByLabelText('שם משתמש'), 'sara')
  await userEvent.type(box.getByLabelText('סיסמה'), 'long enough')
  await userEvent.click(box.getByRole('button', { name: 'כניסה' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(async () => {
  await settled()
  vi.unstubAllGlobals()
  localStorage.clear()
  at('/')
})

describe('when the session ended, and the same person signs in again', () => {
  it('saves the step that was being kept, as it was written', async () => {
    const { state } = serve()
    at('/daf/Berakhot_37b')
    app()
    await userEvent.click(await button('שמירה לחזרה'))
    const front = screen.getByRole('textbox', { name: 'שאלה' })
    await userEvent.type(front, ' ולמה?')
    state.user = null
    await userEvent.click(within(front.closest('form')!).getByRole('button', { name: 'שמירה' }))
    await signIn()
    expect(await screen.findByText(/השלב שמור לחזרה/)).toBeVisible()
    await settled()
    expect(state.cards.map((c) => [c.step, c.front.endsWith(' ולמה?')])).toEqual([[0, true]])
  })

  it('lets go of a step that was kept', async () => {
    const { state } = serve({ cards: [CARD] })
    at('/daf/Berakhot_37b')
    app()
    const remove = await button('להסיר מהחזרה')
    state.user = null
    await userEvent.click(remove)
    await signIn()
    expect(await button('שמירה לחזרה')).toBeVisible()
    await settled()
    expect(state.cards).toEqual([])
    expect(screen.queryByText(/השלב שמור לחזרה/)).toBeNull()
  })

  it('keeps a note as it was changed, in the list of notes', async () => {
    const { state } = serve({ notes: [NOTE] })
    at('/notes')
    app()
    await userEvent.click(await button(/^עריכה/))
    await userEvent.type(screen.getByRole('textbox', { name: /^עריכה/ }), '!')
    state.user = null
    await userEvent.click(screen.getByRole('button', { name: 'שמירה' }))
    await signIn()
    // the words are also in the box they were typed in: it is saved once its buttons are back
    expect(await button(/^עריכה/)).toBeVisible()
    expect(screen.queryByRole('textbox', { name: /^עריכה/ })).toBeNull()
    expect(screen.getByText(`${NOTE.body}!`)).toBeVisible()
    expect(state.notes.map((n) => n.body)).toEqual([`${NOTE.body}!`])
  })

  it('deletes the note on the daf that was to be deleted, once', async () => {
    const { state, asked } = serve({ notes: [NOTE] })
    at('/daf/Berakhot_37b')
    app()
    const remove = await button(/^מחיקה/)
    state.user = null
    await userEvent.click(remove)
    await signIn()
    await waitFor(() => expect(screen.queryByText(NOTE.body)).toBeNull())
    await settled()
    expect(state.notes).toEqual([])
    expect(asked.filter((a) => a.startsWith('DELETE'))).toHaveLength(2) // refused, and then done
  })
})

describe('when nobody pressed anything', () => {
  it('hides a step that is kept, and one that is being written', async () => {
    const { state } = serve({ cards: [CARD] })
    at('/daf/Berakhot_37b')
    app()
    const kept = await screen.findByText(/השלב שמור לחזרה/)
    state.user = null
    lookAgain()
    await waitFor(() => expect(kept).not.toBeVisible())
    // the step itself is for everyone, and so is the next one: what it takes opens the sign-in
    expect(screen.getByRole('heading', { name: step.title })).toBeVisible()
    await userEvent.click(document.getElementById('an-step-1')!)
    await userEvent.click(await button('שמירה לחזרה'))
    await signIn()
    await userEvent.click(await button('שמירה לחזרה'))
    const front = screen.getByRole('textbox', { name: 'שאלה' })
    await userEvent.type(front, ' ולמה?')
    state.user = null
    lookAgain()
    await waitFor(() => expect(front).not.toBeVisible())
    state.user = sara
    lookAgain()
    await waitFor(() => expect(front).toBeVisible())
    expect((front as HTMLTextAreaElement).value).toMatch(/ ולמה\?$/)
  })

  it('does not bring the search of one to the notes of another, with Back', async () => {
    const rivka: User = { ...sara, id: 6, username: 'rivka', display_name: 'Rivka' }
    const { state } = serve({ notes: [NOTE] })
    at('/notes')
    app()
    await userEvent.type(await screen.findByRole('searchbox'), 'חביצא')
    await userEvent.click(await button(/^שורה 2/))
    await screen.findByText(NOTE.body)
    state.user = rivka
    lookAgain()
    await settled()
    window.history.back()
    expect(await screen.findByRole('searchbox')).toHaveValue('')
  })
})
