import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { berakhot37b } from '../anatomy/berakhot37b'
import { App } from '../App'
import { stepDuration } from '../components/Anatomy'
import { Ask } from '../components/Ask'
import { SugyaView } from '../components/SugyaView'
import { I18nProvider } from '../i18n'
import { formatRoute, parseRoute } from '../route'
import type { Shas, Sugya } from '../types'
import daf from './anatomy-daf.json'

const DAF = daf as Record<string, { lines: Record<string, string>; commentary: string[] }>

function json(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  )
}

const shas: Shas = {
  tractates: [
    { title: 'Berakhot', he_title: 'ברכות', seder: 'Seder Zeraim', amudim: ['37a', '37b'] },
  ],
  library: ['Berakhot'],
}

const sugya: Sugya = {
  ref: 'Berakhot 37b',
  work: 'Berakhot',
  source: 'library',
  segments: Object.entries(DAF['Berakhot 37b']!.lines).map(([n, text]) => ({
    ref: `Berakhot 37b:${n}`,
    texts: [{ language: 'he', version: 'v', license: 'CC-BY-SA', text }],
    commentary: [],
  })),
  notes: [],
  previous: 'Berakhot 37a',
  next: null,
  attribution: [],
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('the address of a screen', () => {
  it('names a daf, its anatomy step and every tab, and reads them back', () => {
    expect(formatRoute({ tab: 'learn', ref: 'Berakhot 37b', step: 2 })).toBe(
      '/daf/Berakhot_37b?step=3',
    )
    expect(parseRoute('/daf/Berakhot_37b', '?step=3')).toEqual({
      tab: 'learn',
      ref: 'Berakhot 37b',
      step: 2,
    })
    expect(formatRoute({ tab: 'learn', ref: 'Bava Metzia 94a', step: 0 })).toBe(
      '/daf/Bava_Metzia_94a',
    )
    const rambam = 'Mishneh Torah, Blessings 11'
    expect(parseRoute(formatRoute({ tab: 'learn', ref: rambam }))).toEqual({
      tab: 'learn',
      ref: rambam,
    })
    for (const tab of ['ask', 'study', 'notes', 'corpus'] as const)
      expect(parseRoute(formatRoute({ tab }))).toEqual({ tab })
  })

  it('opens on Ask for an unknown address, and ignores a step that is not a number', () => {
    expect(parseRoute('/nowhere')).toEqual({ tab: 'ask' })
    expect(parseRoute('/daf/Berakhot_2a', '?step=x')).toEqual({ tab: 'learn', ref: 'Berakhot 2a' })
    expect(parseRoute('/daf/%E0%A4%A')).toEqual({ tab: 'learn' })
  })
})

describe('a first visit', () => {
  it('shows the three ways in', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => json([])),
    )
    const onOpen = vi.fn()
    render(
      <I18nProvider>
        <Ask anchorRef={null} onLeaveChavruta={() => undefined} onOpen={onOpen} />
      </I18nProvider>,
    )
    expect(screen.getByText('לראות סוגיה כמכונה')).toBeInTheDocument()
    await userEvent.click(screen.getByText('לראות סוגיה כמכונה'))
    expect(onOpen).toHaveBeenLastCalledWith('Berakhot 37b', 0, true)
    expect(screen.queryByText('סוגיות עם מכונה')).not.toBeInTheDocument()
  })

  it('opens chavruta mode with ways to begin, and names the passage in Hebrew', async () => {
    const asked: { url: string; body: string }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        asked.push({ url, body: String(init?.body ?? '') })
        if (url === '/api/ask')
          return json({
            status: 'answered',
            segments: [{ text: 'מה אומר רב יוסף?', citations: [] }],
            notices: [],
            sources: [],
            unretrieved: [],
            decision: null,
            model: null,
          })
        return json([])
      }),
    )
    render(
      <I18nProvider>
        <Ask
          anchorRef="Berakhot 37b:5"
          anchorLabel="ברכות ל״ז ע״ב, שורה 5"
          onLeaveChavruta={() => undefined}
        />
      </I18nProvider>,
    )
    expect(screen.getByText('ברכות ל״ז ע״ב, שורה 5')).toBeInTheDocument()
    expect(screen.getByText(/היא שואלת אתכם שאלות על הקטע/)).toBeInTheDocument()
    await userEvent.click(screen.getByText('מה הקושי המרכזי בקטע הזה?'))
    await waitFor(() => expect(asked.some((a) => a.url === '/api/ask')).toBe(true))
    const ask = asked.find((a) => a.url === '/api/ask')!
    expect(JSON.parse(ask.body)).toMatchObject({ mode: 'chavruta', anchor_ref: 'Berakhot 37b:5' })
  })
})

describe('the anatomy, for someone who has not seen it', () => {
  const stub = () =>
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url === '/api/shas') return json(shas)
        if (url.startsWith('/api/sugya')) return json(sugya)
        if (url.startsWith('/api/links')) return json({ ref: sugya.ref, groups: {}, total: 0 })
        return json([])
      }),
    )

  it('opens on the step in the address, and tells the address when the step changes', async () => {
    stub()
    const onNavigate = vi.fn()
    render(
      <I18nProvider>
        <SugyaView
          initialRef="Berakhot 37b"
          initialStep={2}
          onNavigate={onNavigate}
          onChavruta={() => undefined}
        />
      </I18nProvider>,
    )
    const third = berakhot37b.steps[2]!
    expect(await screen.findByRole('heading', { name: third.title })).toBeInTheDocument()
    expect(onNavigate).not.toHaveBeenCalled()
    await userEvent.click(document.getElementById('an-step-4')!)
    await waitFor(() => expect(onNavigate).toHaveBeenLastCalledWith('Berakhot 37b', 4))
    // the daf is named in Hebrew first
    expect(screen.getByRole('heading', { level: 2, name: 'ברכות ל״ז ע״ב' })).toBeInTheDocument()
  })

  it('explains how to read it until dismissed, and prompts to try the machine', async () => {
    stub()
    const { unmount } = render(
      <I18nProvider>
        <SugyaView initialRef="Berakhot 37b" onChavruta={() => undefined} />
      </I18nProvider>,
    )
    expect(await screen.findByLabelText('איך קוראים את זה?')).toBeInTheDocument()
    expect(screen.getByText(/נסו בעצמכם/)).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'הבנתי' })[0]!)
    expect(screen.queryByLabelText('איך קוראים את זה?')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'איך קוראים את זה?' })).toBeInTheDocument()
    unmount()
    render(
      <I18nProvider>
        <SugyaView initialRef="Berakhot 37b" onChavruta={() => undefined} />
      </I18nProvider>,
    )
    await screen.findByRole('button', { name: 'איך קוראים את זה?' })
    expect(screen.queryByLabelText('איך קוראים את זה?')).not.toBeInTheDocument()
  })

  it('passes the passage to chavruta with its Hebrew name', async () => {
    stub()
    const onChavruta = vi.fn()
    render(
      <I18nProvider>
        <SugyaView initialRef="Berakhot 37b" onChavruta={onChavruta} />
      </I18nProvider>,
    )
    await screen.findAllByText('ללמוד בחברותא')
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('ברכות'),
    )
    await userEvent.click(screen.getAllByText('ללמוד בחברותא')[0]!)
    expect(onChavruta).toHaveBeenCalledWith('Berakhot 37b:1', 'ברכות ל״ז ע״ב, שורה 1')
  })
})

describe('a link to a daf', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('opens the daf and step it names, and Back returns to it', async () => {
    window.history.replaceState(null, '', '/daf/Berakhot_37b?step=3')
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url === '/api/status')
          return json({
            closed: false,
            until: null,
            reason: null,
            reason_he: null,
            source: 'hebcal',
          })
        if (url === '/api/me')
          return json({ id: 1, username: 'learner', display_name: 'L', role: 'LEARNER' })
        if (url === '/api/shas') return json(shas)
        if (url.startsWith('/api/sugya')) return json(sugya)
        if (url.startsWith('/api/links')) return json({ ref: sugya.ref, groups: {}, total: 0 })
        return json([])
      }),
    )
    render(
      <I18nProvider>
        <App />
      </I18nProvider>,
    )
    expect(
      await screen.findByRole('heading', { name: berakhot37b.steps[2]!.title }),
    ).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'שאלה' })[0]!)
    expect(window.location.pathname).toBe('/')
    expect(await screen.findByText('לראות סוגיה כמכונה')).toBeInTheDocument()
    window.history.back()
    expect(
      await screen.findByRole('heading', { name: berakhot37b.steps[2]!.title }),
    ).toBeInTheDocument()
    expect(window.location.search).toBe('?step=3')
  })
})

describe('playing the sugya', () => {
  const stub = () =>
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url === '/api/shas') return json(shas)
        if (url.startsWith('/api/sugya')) return json(sugya)
        if (url.startsWith('/api/links')) return json({ ref: sugya.ref, groups: {}, total: 0 })
        return json([])
      }),
    )
  const player = () => screen.getByRole('complementary', { name: 'הסוגיה מתנגנת' })

  it('tells the sugya step by step, running the machine with it', async () => {
    stub()
    render(
      <I18nProvider>
        <SugyaView initialRef="Berakhot 37b" onChavruta={() => undefined} />
      </I18nProvider>,
    )
    await userEvent.click(await screen.findByRole('button', { name: 'נגנו את הסוגיה' }))
    expect(within(player()).getByText(berakhot37b.lede)).toBeInTheDocument()
    await userEvent.click(within(player()).getByRole('button', { name: 'הבא' }))
    expect(within(player()).getByText(berakhot37b.steps[0]!.title)).toBeInTheDocument()
    // a step that names a state of the machine sets it
    const i = berakhot37b.steps.findIndex((s) => s.set?.op === 'sheshet')
    const op = String(berakhot37b.steps[i]!.set!.op)
    for (let k = 0; k < i; k++)
      await userEvent.click(within(player()).getByRole('button', { name: 'הבא' }))
    expect(within(player()).getByText(berakhot37b.steps[i]!.title)).toBeInTheDocument()
    expect(document.querySelector(`input[name="an-op"][value="${op}"]`)).toBeChecked()
    // choosing a step by hand pauses it
    await userEvent.click(document.getElementById('an-step-0')!)
    expect(within(player()).getByRole('button', { name: 'המשך' })).toBeInTheDocument()
    await userEvent.click(within(player()).getByRole('button', { name: 'סגירת הנגן' }))
    expect(screen.queryByRole('complementary', { name: 'הסוגיה מתנגנת' })).not.toBeInTheDocument()
  })

  it('moves on by itself, and plays on arrival from a link', async () => {
    stub()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      render(
        <I18nProvider>
          <SugyaView initialRef="Berakhot 37b" autoplay onChavruta={() => undefined} />
        </I18nProvider>,
      )
      expect(
        await screen.findByRole('complementary', { name: 'הסוגיה מתנגנת' }),
      ).toBeInTheDocument()
      await act(() => vi.advanceTimersByTimeAsync(6100))
      expect(within(player()).getByText(berakhot37b.steps[0]!.title)).toBeInTheDocument()
      await act(() => vi.advanceTimersByTimeAsync(stepDuration(berakhot37b.steps[0]!) + 100))
      expect(within(player()).getByText(berakhot37b.steps[1]!.title)).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('gives each step time to read its gloss', () => {
    expect(stepDuration({ ...berakhot37b.steps[0]!, gloss: 'קצר' })).toBe(4500)
    expect(stepDuration({ ...berakhot37b.steps[0]!, gloss: 'א'.repeat(1000) })).toBe(11000)
  })

  it('keeps ?play=1 in a link', () => {
    expect(parseRoute('/daf/Berakhot_37b', '?play=1')).toEqual({
      tab: 'learn',
      ref: 'Berakhot 37b',
      play: true,
    })
    expect(formatRoute({ tab: 'learn', ref: 'Berakhot 37b', step: 2, play: true })).toBe(
      '/daf/Berakhot_37b?step=3&play=1',
    )
  })
})
