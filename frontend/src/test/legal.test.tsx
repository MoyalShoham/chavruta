import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import { I18nProvider } from '../i18n'
import { CONSENT, SIGN_UP_NOTICE, TEXTS } from '../legal'
import type { User } from '../types'
import { json, sara, serve } from './daily.server'

/* The privacy policy, the terms, the consent at sign-up, and deleting. */

type Over = NonNullable<NonNullable<Parameters<typeof serve>[0]>['over']>

const at = (path: string) => window.history.replaceState(null, '', path)
const app = () =>
  render(
    <I18nProvider>
      <App />
    </I18nProvider>,
  )

const open = {
  closed: false,
  until: null,
  reason: null,
  reason_he: null,
  source: 'hebcal',
  guest_reading: true,
  signup: true,
  signup_code: false,
  billing: false,
  legal: true,
}
const details = {
  updated: '2027-01-05',
  business_number: 'עוסק לדוגמה 000',
  postal_address: 'רחוב לדוגמה 1',
  hosting: 'שרתים לדוגמה',
}
const legal: Over = {
  'GET /api/status': () => json(open),
  'GET /api/legal': () => json(details),
}

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  at('/')
})

describe('the privacy policy and the terms', () => {
  it('are pages that take no account, with what the server knows in its place', async () => {
    const { asked } = serve({ as: null, over: legal })
    at('/privacy')
    app()
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('מדיניות פרטיות')
    const text = screen.getByRole('article')
    expect(text).toHaveTextContent('עודכן: 5.1.2027')
    expect(text).toHaveTextContent('שהם מויאל, עוסק לדוגמה 000, רחוב לדוגמה 1. מייל:')
    expect(text).toHaveTextContent('שרתים לדוגמה: האפליקציה, המידע והגיבויים.')
    expect(text.textContent).not.toContain('[')
    expect(within(text).getAllByRole('heading', { level: 2 })).toHaveLength(10)
    // nothing else is asked of the server: the page is there also while the app is closed
    expect(asked).toEqual(['GET /api/legal'])
  })

  it('number the terms, each by its name', async () => {
    serve({ as: null, over: legal })
    at('/terms/')
    app()
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('תנאי שימוש לפיילוט')
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(12)
    expect(items[0]).toHaveTextContent('מי אנחנו. חברותא מופעלת בידי שהם מויאל, עוסק לדוגמה 000.')
    expect(items[11]).toHaveTextContent('שינויים ודין.')
    expect(screen.getByRole('article').textContent).not.toMatch(/[[\]*]/)
  })

  it('show what is still missing in its brackets', async () => {
    const none = { updated: null, business_number: null, postal_address: null, hosting: null }
    serve({ as: null, over: { ...legal, 'GET /api/legal': () => json(none) } })
    at('/privacy')
    app()
    const text = await screen.findByRole('article')
    for (const missing of TEXTS.privacy.text.match(/\[[^\]]+\]/g)!)
      expect(text).toHaveTextContent(missing)
  })

  it('stay in Hebrew, from right to left, in the English app, which says so', async () => {
    localStorage.setItem('chavruta-lang', 'en')
    serve({ as: null, over: legal })
    at('/terms')
    app()
    const text = await screen.findByRole('article')
    expect(text).toHaveAttribute('lang', 'he')
    expect(text).toHaveAttribute('dir', 'rtl')
    expect(screen.getByText('This text is in Hebrew only.')).toBeInTheDocument()
  })

  it('are not there on a server that has none', async () => {
    serve({
      as: null,
      over: { 'GET /api/legal': () => json({ detail: 'none', reason: 'not_found' }, 404) },
    })
    at('/privacy')
    app()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
  })
})

describe('the links to them', () => {
  const links = () =>
    ['מדיניות פרטיות', 'תנאי שימוש'].map((name) =>
      within(screen.getByRole('navigation', { name: 'פרטיות ותנאים' }))
        .getByRole('link', { name })
        .getAttribute('href'),
    )

  it('are at the bottom of every screen, for a guest and for a learner', async () => {
    for (const as of [null, sara])
      for (const path of ['/', '/notes', '/study', '/daf/Arakhin_14a']) {
        serve({ as, over: legal })
        at(path)
        const { unmount } = app()
        await screen.findByRole('navigation', { name: 'פרטיות ותנאים' })
        expect(links(), path).toEqual(['/privacy', '/terms'])
        unmount()
      }
  })

  it('are on the Shabbat screen too, also when it came by a refusal that does not speak of them', async () => {
    const closed = { ...open, closed: true, reason: 'Shabbat', reason_he: 'שבת' }
    serve({ as: null, over: { ...legal, 'GET /api/status': () => json(closed) } })
    const { unmount } = app()
    await screen.findByRole('heading', { level: 1 })
    expect(links()).toEqual(['/privacy', '/terms'])
    unmount()

    const { legal: _, ...refusal } = closed
    serve({ as: sara, over: { ...legal, 'GET /api/me': () => json(refusal, 423) } })
    app()
    await waitFor(() => expect(document.querySelector('.closed')).toBeInTheDocument())
    expect(links()).toEqual(['/privacy', '/terms'])
  })

  it('are nowhere on a server that has no texts', async () => {
    serve({ as: sara })
    app()
    await screen.findByRole('button', { name: 'החשבון שלי' })
    expect(screen.queryByRole('link', { name: 'מדיניות פרטיות' })).not.toBeInTheDocument()
  })
})

describe('opening an account', () => {
  const fill = async (over: Over) => {
    const server = serve({ as: null, over })
    app()
    const header = within(await screen.findByRole('banner'))
    await userEvent.click(await header.findByRole('button', { name: 'כניסה' }))
    const box = within(screen.getByRole('dialog'))
    await userEvent.click(box.getByRole('button', { name: 'אין לי חשבון עדיין' }))
    await userEvent.type(box.getByLabelText('שם משתמש'), 'sara')
    await userEvent.type(box.getByLabelText('סיסמה'), 'a-good-password')
    return { ...server, box }
  }

  it('says what is kept, and takes a consent that nobody ticked for them', async () => {
    const sent: unknown[] = []
    const signUp = (init?: RequestInit) => {
      sent.push(JSON.parse(String(init?.body)))
      return json(sara)
    }
    const { box } = await fill({ ...legal, 'POST /api/signup': signUp })
    const notice = box.getByText(/^בהרשמה נשמרים שם משתמש/)
    expect(notice.textContent).toBe(SIGN_UP_NOTICE.replace(/\[(.+?)\]\(\w+\)/g, '$1'))
    const terms = box.getByRole('link', { name: 'תנאי השימוש' })
    expect(terms).toHaveAttribute('href', '/terms')
    // the form, with what they typed, stays where it is
    expect(terms).toHaveAttribute('target', '_blank')
    const consent = box.getByRole('checkbox', { name: CONSENT })
    expect(consent).not.toBeChecked()

    await userEvent.click(box.getByRole('button', { name: 'פתיחת חשבון' }))
    expect(await box.findByRole('alert')).toHaveTextContent('צריך לסמן את תיבת ההסכמה')
    expect(sent).toEqual([])

    await userEvent.click(consent)
    await userEvent.click(box.getByRole('button', { name: 'פתיחת חשבון' }))
    const account = { username: 'sara', password: 'a-good-password', display_name: '' }
    await waitFor(() => expect(sent).toEqual([{ ...account, consent: true }]))
  })

  it('takes none where the server has no texts, and none to sign in', async () => {
    const sent: unknown[] = []
    const signUp = (init?: RequestInit) => {
      sent.push(JSON.parse(String(init?.body)))
      return json(sara)
    }
    const { box } = await fill({ 'POST /api/signup': signUp })
    expect(box.queryByRole('checkbox')).not.toBeInTheDocument()
    await userEvent.click(box.getByRole('button', { name: 'פתיחת חשבון' }))
    const account = { username: 'sara', password: 'a-good-password', display_name: '' }
    await waitFor(() => expect(sent).toEqual([account]))
  })
})

describe('the question box', () => {
  it('always has the line that says who writes the answer', async () => {
    serve({ as: sara, over: { 'GET /api/conversations': () => json([]) } })
    app()
    const box = await screen.findByRole('textbox')
    const line = screen.getByText('התשובה נכתבת בבינה מלאכותית ויכולה לטעות. בדקו במקור.')
    expect(box.closest('.composer')).toContainElement(line)
  })
})

describe('deleting a conversation', () => {
  const two = [
    { id: 3, title: 'מאימתי קורין', mode: 'ask', created_at: '2026-12-20T10:00:00Z' },
    { id: 4, title: 'ייסורים של אהבה', mode: 'ask', created_at: '2026-12-21T10:00:00Z' },
  ]
  const bin = { name: 'מחיקת השיחה: מאימתי קורין' }

  it('asks first, and takes it off the list', async () => {
    const gone = vi.fn(() => json(null, 204))
    const over: Over = {
      'GET /api/conversations': () => json(two),
      'DELETE /api/conversations/3': gone,
    }
    serve({ as: sara, over })
    app()
    await userEvent.click(await screen.findByRole('button', bin))
    expect(screen.getByText('למחוק את השיחה? אי אפשר להחזיר אותה.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'ביטול' }))
    expect(gone).not.toHaveBeenCalled()
    expect(screen.getByRole('button', bin)).toHaveFocus()

    await userEvent.click(screen.getByRole('button', bin))
    await userEvent.click(screen.getByRole('button', { name: 'מחיקה' }))
    await waitFor(() => expect(screen.queryByRole('button', bin)).not.toBeInTheDocument())
    expect(screen.getByText('ייסורים של אהבה')).toBeInTheDocument()
  })

  it('stays on the list when it could not be deleted', async () => {
    const over: Over = {
      'GET /api/conversations': () => json(two),
      'DELETE /api/conversations/3': () => json({ detail: 'x', reason: 'server_down' }, 503),
    }
    serve({ as: sara, over })
    app()
    await userEvent.click(await screen.findByRole('button', bin))
    await userEvent.click(screen.getByRole('button', { name: 'מחיקה' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', bin)).toBeInTheDocument()
  })
})

describe('deleting the account', () => {
  const panel = async () => {
    app()
    await userEvent.click(await screen.findByRole('button', { name: 'החשבון שלי' }))
    return within(screen.getByRole('dialog'))
  }

  it('takes the password and a press of its own, and says that it was done', async () => {
    const sent: unknown[] = []
    serve({
      as: sara,
      over: {
        'POST /api/account/delete': (init) => {
          sent.push(JSON.parse(String(init?.body)))
          return sent.length === 1
            ? json({ detail: 'x', reason: 'wrong_password' }, 403)
            : json(null, 204)
        },
      },
    })
    const box = await panel()
    await userEvent.click(box.getByRole('button', { name: 'מחיקת החשבון' }))
    const now = box.getByRole('button', { name: 'למחוק את החשבון שלי' })
    expect(now).toBeDisabled()
    const form = within(now.closest('form')!)
    await userEvent.type(form.getByLabelText('הסיסמה הנוכחית'), 'a-good-password')
    await userEvent.click(now)
    expect(await form.findByRole('alert')).toHaveTextContent('הסיסמה הנוכחית לא נכונה.')
    await userEvent.click(now)
    expect(await screen.findByText('החשבון נמחק.')).toBeInTheDocument()
    expect(sent[1]).toEqual({ password: 'a-good-password' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'החשבון שלי' })).not.toBeInTheDocument()
  })

  it('is not offered in the account that everyone shares, nor to the admin', async () => {
    const kept: User[] = [
      { ...sara, username: 'learner' },
      { ...sara, role: 'ADMIN' },
    ]
    for (const as of kept) {
      serve({ as })
      const box = await panel()
      expect(box.getByRole('button', { name: 'החלפת סיסמה' })).toBeInTheDocument()
      expect(box.queryByRole('button', { name: 'מחיקת החשבון' })).not.toBeInTheDocument()
      cleanup()
    }
  })
})
