import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import { AnswerView, emphasis } from '../components/AnswerView'
import { Ask } from '../components/Ask'
import { Corpus } from '../components/Corpus'
import { Study } from '../components/Study'
import { sectionOf, SugyaView } from '../components/SugyaView'
import { I18nProvider } from '../i18n'
import type { Answer, CorpusOverview, Shas, Sugya } from '../types'
import { amudLabel, hebrewNumeral } from '../ui'

const answer: Answer = {
  status: 'answered',
  segments: [
    {
      text: 'One whose dead lies before him is exempt from the Shema.',
      citations: [
        { source_index: 0, ref: 'Mishnah Berakhot 3:1', language: 'he', cited_text: 'x' },
      ],
    },
    { text: ' The Mishnah Berurah adds more.', citations: [] },
  ],
  notices: [
    { kind: 'not_psak', en: 'Not a posek.', he: 'אינה פוסקת.' },
    { kind: 'ask_rabbi_first', en: 'Please ask your rabbi first.', he: 'יש לשאול רב.' },
    { kind: 'unretrieved_mention', en: 'Names an unretrieved source.', he: 'מקור שלא נשלף.' },
  ],
  sources: [
    {
      index: 0,
      ref: 'Mishnah Berakhot 3:1',
      work: 'Mishnah Berakhot',
      category: 'Mishnah',
      url: 'https://www.sefaria.org/Mishnah_Berakhot.3.1',
      texts: [
        {
          language: 'he',
          version: 'Torat Emet 357',
          license: 'Public Domain',
          text: 'מי שמתו מוטל לפניו',
        },
        { language: 'en', version: 'Mishnah Yomit', license: 'CC-BY', text: 'One whose dead...' },
      ],
    },
    {
      index: 1,
      ref: 'Berakhot 17b:1',
      work: 'Berakhot',
      category: 'Talmud',
      url: 'https://www.sefaria.org/Berakhot.17b.1',
      texts: [],
    },
  ],
  unretrieved: ['Mishnah Berurah'],
  decision: {
    reason: 'ok',
    sensitive_area: 'mourning',
    scope: 'in_scope',
    kind: 'practical_halacha',
  },
  model: 'claude-opus-5-5',
}

function json(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

/** A paragraph by its whole text, though its words are separate elements (the dictionary). */
const paragraph = (text: string) => (_: string, el: Element | null) =>
  el?.tagName === 'P' && el.textContent === text

describe('AnswerView', () => {
  it('puts "ask your rabbi" above the answer and disclaimers below it', () => {
    render(
      <I18nProvider>
        <AnswerView answer={answer} />
      </I18nProvider>,
    )
    const rabbi = screen.getByText('יש לשאול רב.')
    const text = screen.getByText(/One whose dead lies/)
    const psak = screen.getByText('אינה פוסקת.')
    expect(rabbi.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(text.compareDocumentPosition(psak) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText('מקור שלא נשלף.')).toBeInTheDocument()
  })

  it('opens the cited source with its version and license', async () => {
    render(
      <I18nProvider>
        <AnswerView answer={answer} />
      </I18nProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: '1' }))
    const source = document.getElementById('source-0')
    expect(source).not.toBeNull()
    const s = within(source as HTMLElement)
    expect(s.getByText('מי שמתו מוטל לפניו')).toHaveAttribute('dir', 'rtl')
    expect(s.getByText(/Public Domain/)).toBeInTheDocument()
    expect(s.getByText(/CC-BY/)).toBeInTheDocument()
    expect(s.getByRole('link')).toHaveAttribute(
      'href',
      'https://www.sefaria.org/Mishnah_Berakhot.3.1',
    )
  })

  it('marks text that is not tied to a source', () => {
    render(
      <I18nProvider>
        <AnswerView answer={answer} />
      </I18nProvider>,
    )
    expect(screen.getByText(/The Mishnah Berurah adds more/)).toHaveClass('uncited')
    expect(screen.getByText(/One whose dead lies/)).toHaveClass('cited')
    expect(screen.getByText('טקסט עם קו מקווקו אינו מצוטט ממקור')).toBeInTheDocument()
  })

  it('shows **bold** as bold, also across citation segments, and never invents emphasis', () => {
    expect(emphasis(['a *', '*b** c'])).toEqual([
      [{ text: 'a ', bold: false }],
      [
        { text: 'b', bold: true },
        { text: ' c', bold: false },
      ],
    ])
    expect(emphasis(['**The sources', ' say** this', ' and 2**3'])).toEqual([
      [{ text: 'The sources', bold: true }],
      [
        { text: ' say', bold: true },
        { text: ' this', bold: false },
      ],
      [{ text: ' and 2**3', bold: false }],
    ])
    const bolded: Answer = {
      ...answer,
      segments: [{ text: '**Not in the sources.** Here is why.', citations: [] }],
    }
    render(
      <I18nProvider>
        <AnswerView answer={bolded} />
      </I18nProvider>,
    )
    expect(screen.getByText('Not in the sources.').tagName).toBe('STRONG')
    expect(screen.queryByText(/\*\*/)).toBeNull()
  })

  it('marks a source looked up on Sefaria for this question', () => {
    const fetched: Answer = {
      ...answer,
      sources: answer.sources.map((src, i) =>
        i === 0 ? { ...src, ref: 'Bava Batra 5a:1', fetched: true } : src,
      ),
      notices: [{ kind: 'fetched', en: 'Looked up on Sefaria.', he: 'נשלף מספריא.' }],
    }
    render(
      <I18nProvider>
        <AnswerView answer={fetched} />
      </I18nProvider>,
    )
    const badge = screen.getByText('מספריא')
    expect(badge).toHaveAttribute('title', 'נשלף מספריא לשאלה הזו; לא חלק מהספרייה')
    expect(screen.getAllByText('מספריא')).toHaveLength(1)
    expect(screen.getByText('נשלף מספריא.')).toHaveClass('notice-fetched')
  })

  it('lists cited sources first and counts them', () => {
    render(
      <I18nProvider>
        <AnswerView answer={answer} />
      </I18nProvider>,
    )
    expect(screen.getByText(/מקורות \(1\/2\)/)).toBeInTheDocument()
  })
})

describe('App', () => {
  it('shows the closed screen on Shabbat and makes no other request', async () => {
    const fetch = vi.fn((url: string) =>
      url === '/api/status'
        ? json({
            closed: true,
            until: '2027-04-24T19:52:00+03:00',
            reason: 'Shabbat',
            reason_he: 'שבת',
            source: 'hebcal',
          })
        : json({}, 500),
    )
    vi.stubGlobal('fetch', fetch)
    render(
      <I18nProvider>
        <App />
      </I18nProvider>,
    )
    expect(await screen.findByText('שבת שלום')).toBeInTheDocument()
    expect(fetch.mock.calls.map((c) => c[0])).toEqual(['/api/status'])
  })

  it('shows a loading screen while the API is still starting', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => json({ detail: 'The API is not responding yet' }, 503)),
    )
    render(
      <I18nProvider>
        <App />
      </I18nProvider>,
    )
    expect(await screen.findByText(/הספרייה נטענת/)).toBeInTheDocument()
  })

  it('closes at once when any request answers 423', async () => {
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
        return json(
          {
            detail: 'closed',
            closed: true,
            until: '2027-04-22T19:51:00+03:00',
            reason: 'Pesach I',
            reason_he: 'פסח א׳',
            source: 'hebcal',
          },
          423,
        )
      }),
    )
    render(
      <I18nProvider>
        <App />
      </I18nProvider>,
    )
    expect(await screen.findByText('חג שמח')).toBeInTheDocument()
  })

  it('is Hebrew and right-to-left first, and switches to English', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        url === '/api/status'
          ? json({ closed: false, until: null, reason: null, reason_he: null, source: 'hebcal' })
          : json({ detail: 'sign in first' }, 401),
      ),
    )
    render(
      <I18nProvider>
        <App />
      </I18nProvider>,
    )
    await screen.findByRole('heading', { name: 'כניסה' })
    expect(document.documentElement.dir).toBe('rtl')
    await userEvent.click(screen.getByRole('button', { name: 'English' }))
    await waitFor(() => expect(document.documentElement.dir).toBe('ltr'))
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'עברית' }))
  })
})

describe('Ask', () => {
  it('survives a scrollIntoView that returns a Promise, as newer Chrome does', async () => {
    // Regression: the scroll effect returned that Promise, React called it as a clean-up, and
    // the page went blank right after signing in.
    const scroll = vi.fn(() => Promise.resolve())
    Element.prototype.scrollIntoView = scroll as unknown as Element['scrollIntoView']
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        url === '/api/ask' ? json({ ...answer, conversation_id: 7 }) : json([]),
      ),
    )
    const { unmount } = render(
      <I18nProvider>
        <Ask anchorRef={null} onLeaveChavruta={() => undefined} />
      </I18nProvider>,
    )
    await userEvent.click(screen.getByText('מאימתי קורין את שמע בערבית?'))
    expect(await screen.findByText(/One whose dead lies/)).toBeInTheDocument()
    expect(scroll).toHaveBeenCalled()
    expect(() => unmount()).not.toThrow()
  })
})

describe('Corpus dashboard', () => {
  it('shows skipped versions with the reason, and what learners reported', async () => {
    const reports = [
      {
        id: 3,
        ref: 'Shabbat 2a',
        step: 1,
        body: 'חסר כאן הסבר',
        created_at: '2026-12-06T10:00:00Z',
      },
    ]
    const data: CorpusOverview = {
      works: [
        {
          id: 1,
          title: 'Berakhot',
          he_title: 'ברכות',
          category: 'Talmud',
          enabled: true,
          synced_at: null,
          chunks: { he: 10, en: 10 },
          embedded: '20/20',
          versions: [
            {
              language: 'he',
              title: 'Wikisource Talmud Bavli',
              license: 'CC-BY-SA',
              included: true,
              reason: null,
            },
            {
              language: 'en',
              title: 'William Davidson Edition',
              license: 'CC-BY-NC',
              included: false,
              reason: 'license CC-BY-NC is not open',
            },
          ],
        },
      ],
      library: { chunks: 20, refs: 10 },
      strictness: 'balanced',
      relevance_threshold: 0.05,
      llm_mode: 'replay',
    }
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => json(url === '/api/anatomy/reports' ? reports : data)),
    )
    const onOpen = vi.fn()
    render(
      <I18nProvider>
        <Corpus onOpen={onOpen} />
      </I18nProvider>,
    )
    expect(await screen.findByText('license CC-BY-NC is not open')).toBeInTheDocument()
    expect(screen.getByText('לא נכלל')).toBeInTheDocument()
    // learners' reports, over all the amudim: each opens the step it is about
    await userEvent.click(await screen.findByRole('button', { name: 'שבת ב׳ ע״א שלב 2' }))
    expect(onOpen).toHaveBeenCalledWith('Shabbat 2a', 1)
  })
})

describe('sectionOf', () => {
  it('maps a segment to its section', () => {
    expect(sectionOf('Berakhot 2a:3')).toBe('Berakhot 2a')
    expect(sectionOf('Rashi on Berakhot 2a:1:1')).toBe('Rashi on Berakhot 2a')
    expect(sectionOf('Deuteronomy 6')).toBe('Deuteronomy 6')
  })
})

describe('any daf of the Shas', () => {
  const shas: Shas = {
    tractates: [
      { title: 'Berakhot', he_title: 'ברכות', seder: 'Seder Zeraim', amudim: ['2a', '2b'] },
      { title: 'Arakhin', he_title: 'ערכין', seder: 'Seder Kodashim', amudim: ['14a', '14b'] },
    ],
    library: ['Berakhot'],
  }
  const daf: Sugya = {
    ref: 'Arakhin 14a',
    work: 'Arakhin',
    source: 'sefaria',
    segments: [
      {
        ref: 'Arakhin 14a:1',
        texts: [
          {
            language: 'he',
            text: 'מלתא אגב אורחיה',
            version: 'Wikisource Talmud Bavli',
            license: 'CC-BY-SA',
          },
        ],
        commentary: [
          {
            ref: 'Rashi on Arakhin 14a:1:1',
            work: 'Rashi on Arakhin',
            language: 'he',
            text: 'רש״י על הדף',
            license: 'Public Domain',
          },
        ],
      },
    ],
    notes: [],
    previous: 'Berakhot 64a',
    next: 'Arakhin 14b',
    attribution: [{ language: 'he', version: 'Wikisource Talmud Bavli', license: 'CC-BY-SA' }],
    skipped: [
      { language: 'en', version: 'William Davidson Edition - English', license: 'CC-BY-NC' },
    ],
  }

  it('numbers a daf in Hebrew letters', () => {
    expect([2, 10, 15, 16, 64, 115, 176].map(hebrewNumeral)).toEqual([
      'ב׳',
      'י׳',
      'ט״ו',
      'ט״ז',
      'ס״ד',
      'קט״ו',
      'קע״ו',
    ])
    expect(amudLabel('14b', 'he')).toBe('י״ד ע״ב')
    expect(amudLabel('14b', 'en')).toBe('14b')
  })

  it('opens a whole daf on its first amud, marked as read from Sefaria', async () => {
    const asked: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        asked.push(url)
        if (url === '/api/shas') return json(shas)
        if (url.startsWith('/api/sugya')) return json(daf)
        if (url.startsWith('/api/links')) return json({ ref: daf.ref, groups: {} })
        return json([])
      }),
    )
    render(
      <I18nProvider>
        <SugyaView initialRef="Arakhin 14" onChavruta={() => undefined} />
      </I18nProvider>,
    )
    expect(await screen.findByText(paragraph('מלתא אגב אורחיה'))).toBeInTheDocument()
    expect(screen.getByText('מספריא')).toBeInTheDocument()
    expect(screen.getByText(/אינו חלק מהספרייה של האתר, ואינו נסרק/)).toBeInTheDocument()
    expect(screen.getByText('William Davidson Edition - English')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('סוגיה')).toHaveValue('Arakhin 14a'))
    expect(screen.getByRole('option', { name: 'י״ד ע״א' })).toBeInTheDocument()
    await waitFor(() => expect(asked).toContain('/api/sugya?ref=Arakhin+14a'))
  })

  it('says where a daf from Sefaria comes from in plain words, in both languages', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url === '/api/shas') return json(shas)
        if (url.startsWith('/api/sugya')) return json(daf)
        if (url.startsWith('/api/links')) return json({ ref: daf.ref, groups: {} })
        return json([])
      }),
    )
    for (const [lang, says] of [
      ['he', 'אינו חלק מהספרייה של האתר'],
      ['en', "not part of this site's library"],
    ] as const) {
      localStorage.setItem('chavruta-lang', lang)
      render(
        <I18nProvider>
          <SugyaView initialRef="Arakhin 14a" onChavruta={() => undefined} />
        </I18nProvider>,
      )
      expect(await screen.findByText(new RegExp(says))).toBeInTheDocument()
      // how the library was tested is our business, not a learner's
      expect(document.body.textContent).not.toMatch(/נמדד|measured/)
      cleanup()
    }
  })

  it('opens a clicked word in the dictionary, Jastrow only, and names what is not shown', async () => {
    const asked: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        asked.push(url)
        if (url === '/api/shas') return json(shas)
        if (url.startsWith('/api/sugya')) return json(daf)
        if (url.startsWith('/api/links')) return json({ ref: daf.ref, groups: {} })
        if (url.startsWith('/api/words'))
          return json({
            word: 'אגב',
            letters: 'אגב',
            ref: 'Arakhin 14a:1',
            abbreviation: false,
            entries: [
              {
                headword: 'אַגַּב',
                lexicon: 'Jastrow Dictionary',
                version: 'London, Luzac, 1903',
                license: 'Public Domain',
                senses: [
                  {
                    depth: 0,
                    runs: [
                      { text: 'by the way of', i: true },
                      { text: ', ' },
                      { text: 'Ber. 2ᵃ', ref: 'Berakhot 2a:1' },
                    ],
                  },
                ],
              },
            ],
            skipped: [{ lexicon: 'Klein Dictionary', license: 'CC-BY-NC' }],
          })
        return json([])
      }),
    )
    render(
      <I18nProvider>
        <SugyaView initialRef="Arakhin 14a" onChavruta={() => undefined} />
      </I18nProvider>,
    )
    await screen.findByText(paragraph('מלתא אגב אורחיה'))
    await userEvent.click(screen.getByText('אגב'))
    const card = await screen.findByRole('dialog', { name: /מילון/ })
    expect(await within(card).findByText('אַגַּב')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'Ber. 2ᵃ' })).toHaveAttribute(
      'href',
      'https://www.sefaria.org/Berakhot_2a.1',
    )
    expect(within(card).getByText('מילון יסטרוב')).toBeInTheDocument()
    expect(within(card).getByText('מילון קליין')).toBeInTheDocument()
    expect(asked).toContain('/api/words?word=%D7%90%D7%92%D7%91&ref=Arakhin+14a%3A1')
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: /מילון/ })).not.toBeInTheDocument()
  })

  it('explains a line in place, from the line and its commentary', async () => {
    const posted: unknown[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url === '/api/shas') return json(shas)
        if (url.startsWith('/api/sugya')) return json(daf)
        if (url.startsWith('/api/links')) return json({ ref: daf.ref, groups: {} })
        if (url === '/api/ask') {
          posted.push(JSON.parse(String(init?.body)))
          return json(answer)
        }
        return json([])
      }),
    )
    render(
      <I18nProvider>
        <SugyaView initialRef="Arakhin 14a" onChavruta={() => undefined} />
      </I18nProvider>,
    )
    await screen.findByText(paragraph('מלתא אגב אורחיה'))
    const button = screen.getByRole('button', { name: /^הסבר לשורה/ })
    await userEvent.click(button)
    expect(await screen.findByText(/exempt from the Shema/)).toBeInTheDocument()
    expect(posted[0]).toMatchObject({ mode: 'explain', anchor_ref: 'Arakhin 14a:1' })
    expect(button).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(button)
    expect(screen.queryByText(/exempt from the Shema/)).not.toBeInTheDocument()
  })

  it('opens the Daf Yomi in the app, also when the library does not hold it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        url === '/api/daf-yomi'
          ? json({
              date: '2026-12-01',
              ref: 'Arakhin 14',
              in_library: false,
              open: 'Arakhin 14a',
              url: 'https://www.sefaria.org/Arakhin_14',
            })
          : json([]),
      ),
    )
    const opened: string[] = []
    render(
      <I18nProvider>
        <Study onOpen={(r) => opened.push(r)} />
      </I18nProvider>,
    )
    await userEvent.click(await screen.findByRole('button', { name: 'ללמוד את הדף' }))
    expect(opened).toEqual(['Arakhin 14a'])
    expect(screen.getByRole('link', { name: /פתיחה בספריא/ })).toBeInTheDocument()
  })
})
