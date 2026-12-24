import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WordText, type OpenWord } from '../components/Dictionary'
import { SugyaView } from '../components/SugyaView'
import { I18nProvider } from '../i18n'
import type { Shas, Sugya, WordLookup } from '../types'
import daf from './anatomy-daf.json'

const LINES = (daf as Record<string, { lines: Record<string, string> }>)['Bava Metzia 94a']!.lines

function json(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  )
}

const shas: Shas = {
  tractates: [
    { title: 'Bava Metzia', he_title: 'בבא מציעא', seder: 'Seder Nezikin', amudim: ['94a'] },
  ],
  library: [],
}

const sugya: Sugya = {
  ref: 'Bava Metzia 94a',
  work: 'Bava Metzia',
  source: 'sefaria',
  segments: ['4', '5'].map((n) => ({
    ref: `Bava Metzia 94a:${n}`,
    texts: [{ language: 'he', version: 'v', license: 'CC-BY-SA', text: LINES[n]! }],
    commentary: [],
  })),
  notes: [],
  previous: null,
  next: null,
  attribution: [],
}

const nothing: WordLookup = {
  word: '',
  letters: '',
  ref: '',
  abbreviation: false,
  entries: [],
  skipped: [],
}

function serve(words: () => Promise<Response>) {
  const asked: URLSearchParams[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (url === '/api/shas') return json(shas)
      if (url.startsWith('/api/sugya')) return json(sugya)
      if (url.startsWith('/api/links')) return json({ ref: sugya.ref, groups: {} })
      if (url.startsWith('/api/anatomy')) return json({}, 404)
      if (url.startsWith('/api/words')) {
        asked.push(new URLSearchParams(url.split('?')[1]))
        return words()
      }
      return json([])
    }),
  )
  return asked
}

const open = () =>
  render(
    <I18nProvider>
      <SugyaView initialRef="Bava Metzia 94a" onChavruta={() => undefined} />
    </I18nProvider>,
  )

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

/** The words of a text, as the dictionary would be asked for them. */
function wordsOf(text: string, mark?: string) {
  const { container, unmount } = render(
    <WordText text={text} refName="x" mark={mark} onOpen={() => undefined} />,
  )
  const words = [...container.querySelectorAll('[data-n]')].map((e) => e.textContent)
  expect(container.textContent).toBe(text)
  unmount()
  return words
}

describe('the words of a text', () => {
  it('ends a word at a maqaf and at punctuation, and keeps an abbreviation whole', () => {
    expect(wordsOf('את־יום')).toEqual(['את', 'יום'])
    expect(wordsOf(`א"ל רב אחא בריה דרבא לרב אשי`)[0]).toBe('א"ל')
    expect(wordsOf(`מחייבין אותו סמך לו כותל אחר כו' עד שיביא`)).toContain("כו'")
    expect(wordsOf('מתני׳ מתנה שומר חנם')).toEqual(['מתני׳', 'מתנה', 'שומר', 'חנם'])
    expect(wordsOf('ומשעבד נפשיה:')).toEqual(['ומשעבד', 'נפשיה'])
  })

  it('opens the whole word also where a mark begins in the middle of it', async () => {
    const opened: OpenWord[] = []
    const { container } = render(
      <WordText
        text="הא מני ר' יהודה היא דאמר"
        refName="x"
        mark="יהודה היא דא"
        markClass="an-mark"
        onOpen={(w) => opened.push(w)}
      />,
    )
    expect(container.querySelector('.an-mark')).toHaveTextContent('יהודה היא דא')
    await userEvent.click(screen.getByText('מר'))
    expect(opened[0]).toMatchObject({ word: 'דאמר', n: 5 })
    await userEvent.click(screen.getByText('דא'))
    expect(opened[1]).toMatchObject({ word: 'דאמר', n: 5 })
  })
})

describe('the dictionary on the daf', () => {
  it('is worked from the keyboard: one stop for a line, arrows between its words', async () => {
    const asked = serve(() => json(nothing))
    open()
    const first = await screen.findByRole('button', { name: 'גמ׳' })
    expect(first).toHaveAccessibleDescription(/Enter פותח את המילה במילון/)
    first.focus()
    await userEvent.keyboard('{ArrowRight}') // nothing before the first word
    expect(first).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}')
    const second = screen.getByRole('button', { name: 'אמאי' })
    expect(second).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'גמ׳' })).not.toBeInTheDocument()
    await userEvent.keyboard('{Enter}')
    const card = await screen.findByRole('dialog', { name: /אמאי/ })
    expect(card).toHaveFocus()
    expect(asked[0]?.get('word')).toBe('אמאי')
    expect(asked[0]?.get('ref')).toBe('Bava Metzia 94a:4')
    expect(second).toHaveClass('word-on')
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(second).toHaveFocus()
    await userEvent.keyboard('{End}')
    expect(screen.getByRole('button', { name: 'בטל' })).toHaveFocus()
  })

  it('says in Hebrew that an abbreviation has no entry, a word is not found, or Sefaria is down', async () => {
    const answers = [
      () => json({ ...nothing, letters: 'גמ', abbreviation: true }),
      () => json({ ...nothing, letters: 'אמאי' }),
      () =>
        json(
          { detail: 'Sefaria could not be reached for the dictionary', reason: 'dictionary' },
          502,
        ),
      () => json({ ...nothing, letters: 'מתנה' }),
    ]
    serve(() => answers.shift()!())
    open()
    await userEvent.click(await screen.findByText('גמ׳'))
    expect(await screen.findByText(/המילון מסביר רק מילים שלמות/)).toBeInTheDocument()
    await userEvent.click(screen.getByText('אמאי'))
    const card = await screen.findByRole('dialog', { name: /אמאי/ })
    expect(await within(card).findByText(/המילה לא נמצאה במילונים/)).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'חיפוש בספריא' })).toHaveAttribute(
      'href',
      expect.stringContaining(encodeURIComponent('אמאי')),
    )
    await userEvent.click(screen.getByText('מתנה'))
    expect(await screen.findByText(/המילון לא זמין כרגע/)).toBeInTheDocument()
    expect(screen.queryByText(/Sefaria could not/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'לנסות שוב' }))
    expect(await screen.findByText(/המילה לא נמצאה במילונים/)).toBeInTheDocument()
    expect(screen.queryByText(/המילון לא זמין כרגע/)).not.toBeInTheDocument()
  })

  it('tells a new learner that words can be tapped, and stops once they have', async () => {
    serve(() => json(nothing))
    const first = open()
    expect(await screen.findByText(/מילה לא מוכרת\? לחצו עליה/)).toBeInTheDocument()
    await userEvent.click(screen.getByText('אמאי'))
    await screen.findByRole('dialog')
    first.unmount()
    open()
    await waitFor(() => expect(screen.getByText('אמאי')).toBeInTheDocument())
    expect(screen.queryByText(/מילה לא מוכרת/)).not.toBeInTheDocument()
  })
})
