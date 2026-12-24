import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccountContext } from '../account'
import { App } from '../App'
import { Ask } from '../components/Ask'
import { PlanButton } from '../components/Plan'
import { I18nProvider } from '../i18n'
import type { User } from '../types'

function json(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  )
}

const open = { closed: false, until: null, reason: null, reason_he: null, source: 'hebcal' }

const free: User = {
  id: 5,
  username: 'sara',
  display_name: 'Sara',
  role: 'LEARNER',
  plan: 'free',
  subscriber: false,
  can_manage: false,
  usage: { today: 2, month: 2, per_day: 3, per_month: 20, left: 1 },
}

afterEach(() => vi.unstubAllGlobals())

describe('the free plan', () => {
  it('says how many free questions are left, and offers a subscription when they run out', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    const fetch = vi.fn((url: string) => {
      if (url === '/api/ask')
        return json(
          { detail: "today's free questions are used up; a subscription removes the limit" },
          402,
        )
      if (url === '/api/billing/checkout')
        return json({ detail: 'payments are not set up on this server yet' }, 503)
      return json([])
    })
    vi.stubGlobal('fetch', fetch)
    render(
      <I18nProvider>
        <AccountContext.Provider value={{ user: free, refresh: () => undefined }}>
          <Ask anchorRef={null} onLeaveChavruta={() => undefined} />
        </AccountContext.Provider>
      </I18nProvider>,
    )
    expect(screen.getByText('נותרו 1 מתוך 3 שאלות חינם')).toBeInTheDocument()
    await userEvent.click(screen.getByText('מאימתי קורין את שמע בערבית?'))
    expect(await screen.findByText(/השאלות החינמיות לתקופה הזו נוצלו/)).toBeInTheDocument()
    // reading stays free, and the notice says so
    expect(screen.getByText(/לצפות בכל אנטומיה שכבר נכתבה/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'הצטרפות למנוי' }))
    expect(await screen.findByText('המנויים ייפתחו בקרוב')).toBeInTheDocument()
  })

  it('says that subscriptions are not open only when that is the reason', async () => {
    let answer: () => Promise<Response> = () => Promise.reject(new TypeError('Failed to fetch'))
    vi.stubGlobal(
      'fetch',
      vi.fn(() => answer()),
    )
    render(
      <I18nProvider>
        <AccountContext.Provider value={{ user: free, refresh: () => undefined }}>
          <PlanButton />
        </AccountContext.Provider>
      </I18nProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'הצטרפות למנוי' }))
    // a lost connection can be tried again, and is not "coming soon"
    const again = await screen.findByRole('button', { name: 'לנסות שוב' })
    expect(again).toBeEnabled()
    answer = () =>
      json({ detail: 'payments are not set up on this server yet', reason: 'payments' }, 503)
    await userEvent.click(again)
    expect(await screen.findByRole('button', { name: 'המנויים ייפתחו בקרוב' })).toBeDisabled()
  })

  it('shows no quota to a subscriber', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => json([])),
    )
    render(
      <I18nProvider>
        <AccountContext.Provider
          value={{
            user: { ...free, plan: 'pro', subscriber: true, usage: null },
            refresh: () => undefined,
          }}
        >
          <Ask anchorRef={null} onLeaveChavruta={() => undefined} />
        </AccountContext.Provider>
      </I18nProvider>,
    )
    expect(screen.queryByText(/שאלות חינם/)).not.toBeInTheDocument()
  })
})

describe('the monthly budget', () => {
  it('says in Hebrew that questions open again next month', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        url === '/api/ask' ? json({ detail: 'used up', reason: 'budget' }, 503) : json([]),
      ),
    )
    render(
      <I18nProvider>
        <AccountContext.Provider value={{ user: free, refresh: () => undefined }}>
          <Ask anchorRef={null} onLeaveChavruta={() => undefined} />
        </AccountContext.Provider>
      </I18nProvider>,
    )
    await userEvent.click(screen.getByText('מאימתי קורין את שמע בערבית?'))
    expect(await screen.findByText(/השאלות נגמרו לחודש הזה/)).toBeInTheDocument()
  })
})

describe('sign-up', () => {
  it('asks for the invite code where the server needs one, and says when it is wrong', async () => {
    const sent: unknown[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url === '/api/status') return json({ ...open, signup: true, signup_code: true })
        if (url === '/api/signup') {
          sent.push(JSON.parse(String(init?.body)))
          return json({ detail: 'wrong invite code' }, 403)
        }
        return json({ detail: 'sign in first' }, 401)
      }),
    )
    render(
      <I18nProvider>
        <App />
      </I18nProvider>,
    )
    await userEvent.click(await screen.findByRole('button', { name: 'אין לי חשבון עדיין' }))
    await userEvent.type(screen.getByLabelText('שם משתמש'), 'sara')
    await userEvent.type(screen.getByLabelText('סיסמה'), 'a-good-password')
    await userEvent.type(screen.getByLabelText('קוד הזמנה'), 'nope')
    await userEvent.click(screen.getByRole('button', { name: 'פתיחת חשבון' }))
    expect(await screen.findByText(/קוד ההזמנה לא נכון/)).toBeInTheDocument()
    expect(sent).toEqual([
      { username: 'sara', password: 'a-good-password', display_name: '', code: 'nope' },
    ])
  })

  it('opens an account where the server allows it', async () => {
    const fetch = vi.fn((url: string, init?: RequestInit) => {
      if (url === '/api/status') return json({ ...open, signup: true, billing: true })
      if (url === '/api/me') return json({ detail: 'sign in first' }, 401)
      if (url === '/api/signup') {
        expect(JSON.parse(String(init?.body))).toEqual({
          username: 'sara',
          password: 'a-good-password',
          display_name: 'Sara',
        })
        return json(free)
      }
      return json([])
    })
    vi.stubGlobal('fetch', fetch)
    Element.prototype.scrollIntoView = vi.fn()
    render(
      <I18nProvider>
        <App />
      </I18nProvider>,
    )
    await userEvent.click(await screen.findByRole('button', { name: 'אין לי חשבון עדיין' }))
    await userEvent.type(screen.getByLabelText('שם משתמש'), 'Sara')
    await userEvent.type(screen.getByLabelText('שם (לא חובה)'), 'Sara')
    await userEvent.type(screen.getByLabelText('סיסמה'), 'a-good-password')
    await userEvent.click(screen.getByRole('button', { name: 'פתיחת חשבון' }))
    expect(await screen.findByRole('button', { name: 'הצטרפות למנוי' })).toBeInTheDocument()
  })

  it('offers no sign-up where the server does not', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        url === '/api/status' ? json(open) : json({ detail: 'sign in first' }, 401),
      ),
    )
    render(
      <I18nProvider>
        <App />
      </I18nProvider>,
    )
    await screen.findByRole('heading', { name: 'כניסה' })
    expect(screen.queryByRole('button', { name: 'אין לי חשבון עדיין' })).not.toBeInTheDocument()
  })
})
