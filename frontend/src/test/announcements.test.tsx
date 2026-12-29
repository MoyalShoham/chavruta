import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import { I18nProvider } from '../i18n'
import type { Announcement, User } from '../types'
import { json, sara, serve } from './daily.server'

/* What the admin announces to everyone: a change, or that the app is closing. */

type Over = NonNullable<NonNullable<Parameters<typeof serve>[0]>['over']>

const at = (path: string) => window.history.replaceState(null, '', path)
const app = () =>
  render(
    <I18nProvider>
      <App />
    </I18nProvider>,
  )

const change: Announcement = { id: 1, body: 'נוסח חדש לתנאי השימוש.', closes_on: null }
const closing: Announcement = { id: 2, body: 'תודה שלמדתם איתנו.', closes_on: '2027-05-04' }

const status = (announcements: Announcement[]) =>
  json({
    closed: false,
    until: null,
    reason: null,
    reason_he: null,
    source: 'hebcal',
    guest_reading: true,
    signup: true,
    signup_code: false,
    billing: false,
    announcements,
  })
const showing = (...announcements: Announcement[]): Over => ({
  'GET /api/status': () => status(announcements),
})

const shown = () => screen.queryAllByRole('region', { name: 'הודעה' })

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  at('/')
})

describe('an announcement', () => {
  it('is at the top of every screen, for a guest and for a learner', async () => {
    for (const as of [null, sara])
      for (const path of ['/', '/notes', '/study', '/daf/Arakhin_14a']) {
        serve({ as, over: showing(change) })
        at(path)
        app()
        const [notice] = await screen.findAllByRole('region', { name: 'הודעה' })
        expect(notice, path).toHaveTextContent('נוסח חדש לתנאי השימוש.')
        cleanup()
      }
  })

  it('of a change goes once it was read, and stays away, but not for the next person', async () => {
    serve({ over: showing(change) })
    app()
    await userEvent.click(await screen.findByRole('button', { name: 'קראתי' }))
    expect(shown()).toEqual([])
    cleanup()

    app()
    await screen.findByRole('button', { name: 'החשבון שלי' })
    expect(shown()).toEqual([])
    cleanup()

    serve({ as: { ...sara, id: 6, username: 'dina' }, over: showing(change) })
    app()
    expect(await screen.findByRole('button', { name: 'קראתי' })).toBeInTheDocument()
  })

  it('of a closing says the day, and cannot be put away', async () => {
    serve({ over: showing(closing) })
    app()
    const notice = await screen.findByRole('region', { name: 'הודעה' })
    expect(notice).toHaveTextContent('חברותא תיסגר ב-4.5.2027.')
    expect(notice).toHaveTextContent('עד אז אפשר להעתיק מכאן את ההערות שלכם.')
    expect(notice).toHaveTextContent('תודה שלמדתם איתנו.')
    expect(within(notice).queryByRole('button')).not.toBeInTheDocument()
  })

  it('is not there when nothing was announced', async () => {
    serve()
    app()
    await screen.findByRole('button', { name: 'החשבון שלי' })
    expect(shown()).toEqual([])
  })
})

describe('announcing', () => {
  const admin: User = { ...sara, role: 'ADMIN' }
  const corpus = () => json({ works: [], library: { chunks: 0, refs: 0 }, strictness: 'balanced' })

  /** A server that keeps what is announced, as the real one does. */
  const page = async (up: Announcement[] = [], refuse = false) => {
    const sent: unknown[] = []
    const over: Over = {
      'GET /api/status': () => status(up),
      'GET /api/corpus': corpus,
      'POST /api/announcements': (init) => {
        const body = JSON.parse(String(init?.body)) as Omit<Announcement, 'id'>
        sent.push(body)
        if (refuse) return json({ detail: 'x', reason: 'closing_too_soon' }, 422)
        up = [{ ...body, id: 7 }, ...up]
        return json(up[0], 201)
      },
      'DELETE /api/announcements/7': () => {
        up = up.filter((a) => a.id !== 7)
        return json(null, 204)
      },
    }
    serve({ as: admin, over })
    at('/library')
    app()
    const title = await screen.findByText('הודעה לכולם')
    await userEvent.click(title)
    return { sent, form: within(title.closest('details')!) }
  }

  it('shows it at once, and taking it down takes it off the screen', async () => {
    const { sent, form } = await page()
    const now = form.getByRole('button', { name: 'לפרסם לכולם' })
    expect(now).toBeDisabled()
    await userEvent.type(form.getByLabelText('מה לכתוב בהודעה'), 'שינינו את המכסה.')
    await userEvent.click(now)
    await waitFor(() => expect(shown()).toHaveLength(1))
    expect(shown()[0]).toHaveTextContent('שינינו את המכסה.')
    expect(sent).toEqual([{ body: 'שינינו את המכסה.', closes_on: null }])
    expect(form.getByLabelText('מה לכתוב בהודעה')).toHaveValue('')

    await userEvent.click(form.getByRole('button', { name: 'הסרת ההודעה' }))
    await waitFor(() => expect(shown()).toEqual([]))
  })

  it('a closing takes its day, and says why when the day is too near', async () => {
    const { sent, form } = await page([], true)
    await userEvent.click(form.getByRole('checkbox', { name: 'האפליקציה נסגרת' }))
    const now = form.getByRole('button', { name: 'לפרסם לכולם' })
    expect(now).toBeDisabled()
    const day = form.getByLabelText('יום הסגירה, לפחות 14 יום מהיום')
    await userEvent.type(day, '2027-05-04')
    await userEvent.click(now)
    expect(await form.findByRole('alert')).toHaveTextContent('לפחות 14 יום מראש')
    expect(sent).toEqual([{ body: '', closes_on: '2027-05-04' }])
    expect(day).toHaveValue('2027-05-04') // to be changed, not typed again
    expect(shown()).toEqual([])
  })

  it('is only for the admin', async () => {
    serve({ over: { 'GET /api/corpus': corpus } })
    at('/library')
    app()
    await screen.findByRole('button', { name: 'החשבון שלי' })
    expect(screen.queryByText('הודעה לכולם')).not.toBeInTheDocument()
  })
})
