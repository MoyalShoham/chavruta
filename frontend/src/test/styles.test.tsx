import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import { I18nProvider } from '../i18n'
import type { Card, User } from '../types'
import { fontSize, given, px } from './cascade'
import { json, sara, serve, written } from './daily.server'

/* How the stylesheets meet what the app really puts on the screen. */

const PHONES = [360, 390, 430, 720]
const at = (path: string) => window.history.replaceState(null, '', path)
const app = () =>
  render(
    <I18nProvider>
      <App />
    </I18nProvider>,
  )

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  delete document.documentElement.dataset.size
  at('/')
})

const note = { id: 1, ref: 'Arakhin 14a:1', body: 'הערה', updated_at: '2026-12-20T10:00:00Z' }
const card: Card = {
  id: 8,
  ref: 'Arakhin 14a:1',
  front: 'חזית',
  back: 'גב',
  due: null,
  interval: 0,
  repetitions: 0,
  ease: 2.5,
  origin: 'anatomy',
  step: 0,
  anatomy: 'draft',
  changed: false,
}
const press = async (name: string | RegExp, where: HTMLElement = document.body) =>
  userEvent.click((await within(where).findAllByRole('button', { name }))[0]!)

describe('a field on a phone', () => {
  const works = [
    { title: 'Genesis', he_title: 'בראשית', category: 'Tanakh', enabled: true, sections: [] },
  ]
  const over = {
    'GET /api/works': () => json(works),
    'GET /api/accounts': () =>
      json([{ username: 'dina', display_name: 'Dina', role: 'LEARNER', created_at: '2026-12-01' }]),
    'GET /api/corpus': () =>
      json({ works: [], library: { chunks: 0, refs: 0 }, strictness: 'balanced' }),
  }
  const admin: User = { ...sara, role: 'ADMIN' }
  const anatomies = { 'Arakhin 14a': written() }

  /** the fields on the screen that take text or open a list */
  const fields = () =>
    [...document.querySelectorAll('input, select, textarea')].filter(
      (x) => !x.matches('[type="checkbox"], [type="radio"], [type="range"], [hidden]'),
    )
  let seen = 0
  function look() {
    for (const field of fields()) {
      seen += 1
      const label = field.getAttribute('aria-label') ?? field.closest('label')?.textContent
      for (const width of PHONES)
        expect(fontSize(field, width), `${label} at ${width}`).toBeGreaterThanOrEqual(16)
    }
  }

  it.each(['small', 'largest'])(
    'has letters of 16px or more, so the phone does not zoom in: at the %s text size',
    async (size) => {
      localStorage.setItem('chavruta-text-size', size)
      document.documentElement.dataset.size = size
      seen = 0

      serve({ as: admin, notes: [note], anatomies, over })
      at('/daf/Arakhin_14a')
      app()
      const line = (await screen.findByText('הערה')).closest('article')!
      await press(/^עריכה/, line)
      await press('הוספת הערה', line)
      await press('כרטיסי חזרה', line)
      await press('שמירה לחזרה')
      await press(/תיקון/)
      look()
      cleanup()

      serve({ anatomies, over })
      at('/daf/Arakhin_14a')
      app()
      await press(/טעות/)
      look()
      cleanup()

      serve({ as: admin, notes: [note], over })
      for (const path of ['/', '/notes', '/study', '/library']) {
        at(path)
        app()
        await waitFor(() => expect(fields().length).toBeGreaterThan(0))
        look()
        cleanup()
      }

      serve({ as: null })
      at('/')
      app()
      await press('כניסה')
      await screen.findByRole('dialog')
      look()
      expect(seen).toBeGreaterThanOrEqual(24) // the screens and forms above were really there
    },
  )
})

describe('the buttons of a review card', () => {
  const open = async () => {
    serve({ cards: [card] })
    at('/study')
    app()
    return screen.findByRole('button', { name: 'הצגת התשובה' })
  }

  it('show the answer first, and offer the step in the daf quietly beside the grades', async () => {
    const show = await open()
    for (const width of [...PHONES, 1280]) {
      expect(given(show, ['background'], width)).toBe('var(--accent)')
      expect(px(given(show, ['min-height'], width)!, width)).toBeGreaterThanOrEqual(38)
    }
    await userEvent.click(show)
    const step = screen.getByRole('button', { name: 'לפתוח את השלב בדף' })
    for (const width of [...PHONES, 1280]) {
      expect(given(step, ['background'], width)).toBe('transparent')
      expect(given(step, ['color'], width)).toBe('var(--ink-3)')
      expect(given(step, ['border'], width)).toBe('none')
      expect(px(given(step, ['min-height'], width)!, width)).toBeGreaterThanOrEqual(40)
    }
  })
})
