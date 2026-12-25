import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { JumpTo } from '../components/JumpTo'
import { SugyaView } from '../components/SugyaView'
import { I18nProvider } from '../i18n'
import { readPlace, type Option } from '../jump'
import { BOOKS, TRACTATES } from '../names'
import { byPlace, placeLabel, placeOf } from '../places'
import type { Shas } from '../types'
import { hebrewNumeral } from '../ui'
import { repoFile } from './repo'

/** the list the server sends, from the file it sends it from */
const shas: Shas = {
  tractates: (JSON.parse(repoFile('backend/src/chavruta/shas.json')) as Pick<Shas, 'tractates'>)
    .tractates,
  library: ['Berakhot'],
}
const { tractates } = shas
const refs = (options: Option[]) =>
  options.map((o) => (o.kind === 'amud' ? o.ref : `${o.tractate.title}…`))
const read = (typed: string, here?: string) => refs(readPlace(typed, tractates, here).options)

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('a place as a learner types it', () => {
  // what is typed, and the places offered, the first being the one Enter opens
  it.each<[string, string[]]>([
    // the ways a daf is written
    ['ברכות לז ב', ['Berakhot 37b']],
    ['ברכות ל״ז ע״ב', ['Berakhot 37b']],
    ['ברכות ל"ז ע"ב', ['Berakhot 37b']],
    ["ברכות ל'ז ב'", ['Berakhot 37b']],
    ['מסכת ברכות דף ל״ז עמוד ב׳', ['Berakhot 37b']],
    ['ברכות דף לז עמ׳ ב', ['Berakhot 37b']],
    ['ברכות, לז:', ['Berakhot 37b']],
    ['ברכות לז.', ['Berakhot 37a']],
    // the dot or the colon of a daf, inside a citation or at the end of a sentence
    ['(ברכות לז:)', ['Berakhot 37b']],
    ['(ברכות לז.)', ['Berakhot 37a']],
    ['(ברכות לז:).', ['Berakhot 37b']],
    ['(ברכות לז.):', ['Berakhot 37a']],
    ['[ברכות לז:].', ['Berakhot 37b']],
    ['[ברכות ל״ז.]', ['Berakhot 37a']],
    ['ברכות (לז:)', ['Berakhot 37b']],
    ['ברכות לז:.', ['Berakhot 37b']],
    ['ברכות לז:,', ['Berakhot 37b']],
    ['ברכות לז:;', ['Berakhot 37b']],
    ['ברכות לז.,', ['Berakhot 37a']],
    ['״ברכות לז:״,', ['Berakhot 37b']],
    ['ברכות לז : )', ['Berakhot 37b']],
    ['(ב״מ כא:).', ['Bava Metzia 21b']],
    ['(ברכות ל״ז ע״ב).', ['Berakhot 37b']],
    ['(ברכות לז)', ['Berakhot 37a', 'Berakhot 37b']],
    ['(Berakhot 37b).', ['Berakhot 37b']],
    ['(Berakhot 37b:5).', ['Berakhot 37b']],
    ['ברכות 37 ב', ['Berakhot 37b']],
    ['ברכות 37ב', ['Berakhot 37b']],
    ['ברכות 37b', ['Berakhot 37b']],
    ['  ברכות   לז   ב  ', ['Berakhot 37b']],
    ['בְּרָכוֹת לז ב', ['Berakhot 37b']],
    ['בבא מציעא דף כ״א ע״א', ['Bava Metzia 21a']],
    ['Berakhot 37b', ['Berakhot 37b']],
    ['berakhot 37 B', ['Berakhot 37b']],
    ['Berakhot 37b:5', ['Berakhot 37b']],
    ['Tractate Berakhot, daf 37b', ['Berakhot 37b']],
    ['Brachos 37b', ['Berakhot 37b']],
    ["Ta'anit 20b", ['Taanit 20b']],
    // both sides, when none was typed
    ['ב״מ כא', ['Bava Metzia 21a', 'Bava Metzia 21b']],
    ['סוכה טו', ['Sukkah 15a', 'Sukkah 15b']],
    ['סוכה טז', ['Sukkah 16a', 'Sukkah 16b']],
    ['ב״ב קעו ב', ['Bava Batra 176b']],
    ['שבת ק״ך ב', ['Shabbat 120b']],
    ['שבת ק״ן ב', ['Shabbat 150b']],
    // the abbreviations in common use
    ['ב"ק ב', ['Bava Kamma 2a', 'Bava Kamma 2b']],
    ['ב״ב ב', ['Bava Batra 2a', 'Bava Batra 2b']],
    ['ר״ה טז ב', ['Rosh Hashanah 16b']],
    ['ע״ז יח', ['Avodah Zarah 18a', 'Avodah Zarah 18b']],
    ['מו״ק כח א', ['Moed Katan 28a']],
    ['מ״ק כח א', ['Moed Katan 28a']],
    ['bm 21a', ['Bava Metzia 21a']],
    ['BM21a', ['Bava Metzia 21a']],
    ['b. metz. 21a', ['Bava Metzia 21a']],
    ['bk 83', ['Bava Kamma 83a', 'Bava Kamma 83b']],
    ['rh 16b', ['Rosh Hashanah 16b']],
    ['az 18a', ['Avodah Zarah 18a']],
    // part of a name, and the second word of it
    ['סנה לז', ['Sanhedrin 37a', 'Sanhedrin 37b']],
    ['ב׳ מציעא נט ב', ['Bava Metzia 59b']],
    ['מציעא נט ב', ['Bava Metzia 59b']],
    ['קמא פג ב', ['Bava Kamma 83b']],
    // other spellings
    ['נידה יז א', ['Niddah 17a']],
    ['קדושין ל ב', ['Kiddushin 30b']],
    ['מגלה ז ב', ['Megillah 7b']],
    // more than one tractate fits: all of them, and none is guessed
    ['בבא כא א', ['Bava Kamma 21a', 'Bava Metzia 21a', 'Bava Batra 21a']],
    ['בבא', ['Bava Kamma…', 'Bava Metzia…', 'Bava Batra…']],
    ['בב', ['Bava Batra…', 'Bava Kamma…', 'Bava Metzia…']],
    ['נד', ['Nedarim…', 'Niddah…']],
    ['שב', ['Shabbat…', 'Shevuot…']],
    ['נד ס', ['Nedarim 60a', 'Nedarim 60b', 'Niddah 60a', 'Niddah 60b']],
    // only a tractate, still being typed
    ['ברכו', ['Berakhot…']],
    ['ראש', ['Rosh Hashanah…']],
  ])('%s', (typed, places) => {
    expect(read(typed)).toEqual(places)
  })

  it('offers the dapim a numeral can still become, the one typed first', () => {
    expect(read('ברכות ל').slice(0, 4)).toEqual([
      'Berakhot 30a',
      'Berakhot 30b',
      'Berakhot 31a',
      'Berakhot 31b',
    ])
    expect(read('ברכות ל')).toHaveLength(20)
    expect(read('Berakhot 6')).toEqual([
      'Berakhot 6a',
      'Berakhot 6b',
      'Berakhot 60a',
      'Berakhot 60b',
      'Berakhot 61a',
      'Berakhot 61b',
      'Berakhot 62a',
      'Berakhot 62b',
      'Berakhot 63a',
      'Berakhot 63b',
      'Berakhot 64a',
    ])
  })

  it('offers every amud of a tractate once its name is whole', () => {
    expect(read('ברכות')).toEqual(tractates[0]?.amudim.map((a) => `Berakhot ${a}`))
    expect(read('תמיד')[0]).toBe('Tamid 25b')
  })

  it('reads a daf with no tractate in the one on the page, beside the tractates it could begin', () => {
    expect(read('לח ב', 'Berakhot')).toEqual(['Berakhot 38b'])
    expect(read('38b', 'Berakhot')).toEqual(['Berakhot 38b'])
    expect(read('נד', 'Berakhot')).toEqual(['Nedarim…', 'Niddah…', 'Berakhot 54a', 'Berakhot 54b'])
    expect(read('לח ב')).toEqual([])
    // with its side it is a place on this page before it is the start of a name and another daf
    expect(read('נד ע״ב', 'Shabbat')[0]).toBe('Shabbat 54b')
    expect(read('נד ע״ב', 'Shabbat')).toContain('Nedarim 72a')
    expect(read('קיד ע״ב', 'Shabbat')[0]).toBe('Shabbat 114b')
    expect(read('מג ב', 'Berakhot')).toEqual(['Berakhot 43b', 'Megillah 2a', 'Megillah 2b'])
    expect(read('(נד:)', 'Shabbat')[0]).toBe('Shabbat 54b')
    // and a whole name comes before the page: "קידושין ל״ד ב" is never a daf of Shabbat
    expect(read('ברכות לז ב', 'Shabbat')).toEqual(['Berakhot 37b'])
  })

  it('reads every amud, typed on the page of its own tractate without its name, as itself', () => {
    const elsewhere = new Map<string, string[]>()
    let n = 0
    for (const x of tractates)
      for (const amud of x.amudim) {
        const daf = hebrewNumeral(Number.parseInt(amud, 10)).replace(/[׳״]/g, '')
        const b = amud.endsWith('b')
        for (const typed of [
          `${daf} ${b ? 'ע״ב' : 'ע״א'}`,
          `${daf} ${b ? 'ב' : 'א'}`,
          `${daf}${b ? ':' : '.'}`,
          `(${daf}${b ? ':' : '.'})`,
        ]) {
          n += 1
          const places = read(typed, x.title)
          if (places[0] === `${x.title} ${amud}`) continue
          elsewhere.set(typed, [...(elsewhere.get(typed) ?? []), x.title])
          expect([typed, x.title, places]).toEqual([
            typed,
            x.title,
            expect.arrayContaining([
              expect.stringMatching(/^Avodah Zarah /),
              `${x.title} ${amud}`,
            ]) as unknown,
          ])
        }
      }
    expect(n).toBeGreaterThan(4 * 5300)
    // ע״ז is daf 77 and also the common way to write עבודה זרה, so these are two places, and both are
    // offered: the tractate whose whole name was typed, and the daf of this page
    expect([...elsewhere.keys()].sort()).toEqual(['עז ב', 'עז ע״א', 'עז ע״ב'])
    const long = tractates.filter((x) => x.amudim.includes('77a')).map((x) => x.title)
    expect(elsewhere.get('עז ע״א')).toEqual(long)
    expect(elsewhere.get('עז ע״ב')).toEqual(long)
    // עבודה זרה begins on daf 2, so "עז א" is only daf 77 of this page
    expect(read('עז א', 'Shabbat')).toEqual(['Shabbat 77a'])
  }, 30_000)

  it.each<[string, string, number, 'a' | 'b' | null, string[]]>([
    ['ברכות סה', 'Berakhot', 65, null, []],
    ['ברכות א', 'Berakhot', 1, null, []],
    ['ברכות סד ב', 'Berakhot', 64, 'b', ['Berakhot 64a']],
    ['ברכות ע״א', 'Berakhot', 71, null, []],
    ['בבא מציעא קיט ב', 'Bava Metzia', 119, 'b', ['Bava Metzia 119a']],
    ['תמיד ב', 'Tamid', 2, null, []],
    ['נזיר לג ב', 'Nazir', 33, 'b', ['Nazir 33a']],
    ['Horayot 15a', 'Horayot', 15, 'a', []],
  ])(
    'says there is no %s, and offers only the other side of it',
    (typed, title, daf, side, near) => {
      const r = readPlace(typed, tractates)
      expect(r.missing).toMatchObject({ daf, side })
      expect(r.missing?.tractates.map((x) => x.title)).toEqual([title])
      expect(refs(r.options)).toEqual(near)
    },
  )

  it('says so when none of the tractates that fit has the daf', () => {
    const r = readPlace('בבא קפ', tractates)
    expect(r.options).toEqual([])
    expect(r.missing?.tractates.map((x) => x.title)).toEqual([
      'Bava Kamma',
      'Bava Metzia',
      'Bava Batra',
    ])
  })

  it.each(['אבות ב', 'שולחן ערוך', 'xyz 5', 'שקלים ב', 'מידות לד', 'קינים כב', 'לח ב', '37b'])(
    'knows no tractate in %s',
    (typed) => {
      expect(readPlace(typed, tractates)).toEqual({ options: [], unknown: true })
    },
  )

  it('asks which daf when what follows the tractate is not one', () => {
    for (const typed of ['ברכות שלום', 'ברכות יה', 'ברכות לז ג', 'Berakhot 37b 5']) {
      const r = readPlace(typed, tractates)
      expect([typed, r.unread?.title, r.options]).toEqual([typed, 'Berakhot', []])
    }
  })

  it('says nothing yet about what is only on its way', () => {
    for (const typed of ['', '  ', 'מס', 'מסכ', 'מסכת', 'דף', 'trac', '״', '.'])
      expect([typed, readPlace(typed, tractates)]).toEqual([typed, { options: [] }])
    // every beginning of a place in full is a place, or nothing: never a complaint on the way
    for (const whole of ['מסכת ברכות דף ל״ז עמוד ב׳', 'Tractate Bava Metzia daf 21b'])
      for (let i = 1; i <= whole.length; i++) {
        const r = readPlace(whole.slice(0, i), tractates)
        expect([whole.slice(0, i), r.unknown, r.unread, r.missing]).toEqual([
          whole.slice(0, i),
          undefined,
          undefined,
          undefined,
        ])
      }
  })

  it('reaches every amud of the Shas by its Hebrew name, and by its own reference', () => {
    let n = 0
    for (const x of tractates)
      for (const amud of x.amudim) {
        const ref = `${x.title} ${amud}`
        n += 1
        const label = placeLabel(ref, 'he')
        expect([label, read(label)[0]]).toEqual([label, ref])
        expect(read(ref)[0]).toBe(ref)
      }
    expect(n).toBeGreaterThan(5300)
  })

  it('gives no two tractates the same name', () => {
    for (const x of tractates) {
      const first = readPlace(`${x.he_title} כו`, tractates)
      const titles = new Set([
        ...first.options.map((o) => o.tractate.title),
        ...(first.missing?.tractates ?? []).map((y) => y.title),
      ])
      expect([...titles]).toEqual([x.title])
    }
  })
})

describe('a reference as the learner reads it', () => {
  it('has the tractates of the server, in its order and by its names', () => {
    expect(Object.entries(TRACTATES)).toEqual(tractates.map((x) => [x.title, x.he_title]))
  })

  it.each([
    ['Berakhot 37b', 'ברכות ל״ז ע״ב'],
    ['Berakhot 37b:5', 'ברכות ל״ז ע״ב, שורה 5'],
    ['Berakhot 37b:5-7', 'ברכות ל״ז ע״ב, שורות 5–7'],
    ['Arakhin 14', 'ערכין י״ד'],
    ['Berakhot 2a-3b', 'ברכות ב׳ ע״א – ג׳ ע״ב'],
    ['Berakhot 2a:3-2b:1', 'ברכות ב׳ ע״א, שורה 3 – ב׳ ע״ב, שורה 1'],
    ['Rashi on Berakhot 2a:1:3', 'רש״י על ברכות ב׳ ע״א, שורה 1, דיבור 3'],
    ['Tosafot on Bava Metzia 21a:1', 'תוספות על בבא מציעא כ״א ע״א, שורה 1'],
    ['Genesis 1', 'בראשית א׳'],
    ['Genesis 1:26', 'בראשית א׳, כ״ו'],
    ['Deuteronomy 6:4-9', 'דברים ו׳, ד׳–ט׳'],
    ['I Samuel 1:10', 'שמואל א א׳, י׳'],
    ['Song of Songs 2:3', 'שיר השירים ב׳, ג׳'],
    ['Mishnah Berakhot 1:1', 'משנה ברכות א׳, א׳'],
    ['Mishneh Torah, Blessings 1:1', 'משנה תורה, הלכות ברכות א׳, א׳'],
    ['Shulchan Arukh, Orach Chayim 697:1', 'שולחן ערוך, אורח חיים תרצ״ז, א׳'],
    ['Berakhot', 'ברכות'],
    // no Hebrew name for the book, or a place written in a way of its own: as it is
    ['Sefer HaChinukh 1:1', 'Sefer HaChinukh 1:1'],
    ['Jerusalem Talmud Berakhot 1:1:2-5', 'Jerusalem Talmud Berakhot 1:1:2-5'],
    ['Genesis Rabbah 1:1', 'Genesis Rabbah 1:1'],
    ['Berakhot 37c', 'Berakhot 37c'],
  ])('%s', (ref, he) => {
    expect(placeLabel(ref, 'he')).toBe(he)
    expect(placeLabel(ref, 'en')).toBe(ref)
  })

  it('writes chapters past the letters of a daf', () => {
    expect([400, 500, 697, 1000].map(hebrewNumeral)).toEqual(['ת׳', 'ת״ק', 'תרצ״ז', '1000'])
  })

  it('puts places in the order of the books', () => {
    const sorted = [
      'Genesis 2:1',
      'Shabbat 2a:1',
      'Berakhot 10a:1',
      'Unknown Book 3',
      'Berakhot 2b:10',
      'Berakhot 2b:2',
      'Berakhot 2a:3',
      'Berakhot 2b',
    ]
      .map(placeOf)
      .sort(byPlace)
      .map((p) => `${p.section}${p.line ? `:${p.line}` : ''}`)
    expect(sorted).toEqual([
      'Berakhot 2a:3',
      'Berakhot 2b',
      'Berakhot 2b:2',
      'Berakhot 2b:10',
      'Berakhot 10a:1',
      'Shabbat 2a:1',
      'Genesis 2:1',
      'Unknown Book 3',
    ])
    expect(Object.keys(BOOKS)).toContain('Genesis')
  })
})

describe('the field', () => {
  function field(here = 'Berakhot', daf: string | null = 'Arakhin 14a') {
    const went: string[] = []
    const asked: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        asked.push(url)
        return daf === null
          ? Promise.reject(new TypeError('offline'))
          : Promise.resolve(new Response(JSON.stringify({ open: daf })))
      }),
    )
    render(
      <I18nProvider>
        <JumpTo shas={shas} here={here} onGo={(r) => went.push(r)} />
      </I18nProvider>,
    )
    return { went, asked, input: screen.getByRole('combobox', { name: 'מעבר לדף' }) }
  }
  const options = () => screen.queryAllByRole('option').map((o) => o.textContent)
  const current = (input: HTMLElement) =>
    document.getElementById(input.getAttribute('aria-activedescendant') ?? '')?.textContent

  it('goes to what was typed on Enter, and empties itself', async () => {
    const { went, input } = field()
    expect(input).toHaveAttribute('aria-expanded', 'false')
    await userEvent.type(input, 'ב״מ כא')
    expect(input).toHaveAttribute('aria-expanded', 'true')
    expect(options()).toEqual(['בבא מציעא כ״א ע״א', 'בבא מציעא כ״א ע״ב'])
    expect(current(input)).toBe('בבא מציעא כ״א ע״א')
    expect(screen.getByRole('status')).toHaveTextContent('2 אפשרויות')
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(went).toEqual(['Bava Metzia 21b'])
    expect(input).toHaveValue('')
    expect(input).not.toHaveFocus()
    expect(input).toHaveAttribute('aria-expanded', 'false')
  })

  it('fills in a tractate and then offers its dapim', async () => {
    const { went, input } = field()
    await userEvent.type(input, 'סנה')
    expect(options()).toEqual(['סנהדרין'])
    await userEvent.click(screen.getByRole('option', { name: 'סנהדרין' }))
    expect(input).toHaveValue('סנהדרין ')
    expect(input).toHaveFocus()
    expect(options()[0]).toBe('סנהדרין ב׳ ע״א')
    await userEvent.type(input, 'לז א')
    await userEvent.click(screen.getByRole('option', { name: 'סנהדרין ל״ז ע״א' }))
    expect(went).toEqual(['Sanhedrin 37a'])
  })

  it('says when there is no such daf, offers the side there is, and does not go there by itself', async () => {
    const { went, input } = field()
    await userEvent.type(input, 'ברכות סד ב')
    const says = 'אין דף כזה: ברכות ס״ד ע״ב. במסכת ברכות הדפים הם מ־ב׳ ע״א עד ס״ד ע״א.'
    expect(screen.getByRole('status')).toHaveTextContent(says)
    expect(input).not.toHaveAttribute('aria-activedescendant')
    await userEvent.keyboard('{Enter}')
    expect(went).toEqual([])
    await userEvent.keyboard('{ArrowDown}')
    expect(current(input)).toBe('ברכות ס״ד ע״א')
    await userEvent.keyboard('{Enter}')
    expect(went).toEqual(['Berakhot 64a'])
  })

  it('says when there is no such tractate, and when the daf is not clear', async () => {
    const { input } = field('')
    // שקלים, מידות and קינים are tractates that are not in the app: it does not say there are none
    for (const typed of ['אבות ב', 'שקלים ב', 'מידות לד', 'קינים כב']) {
      await userEvent.type(input, typed)
      expect(screen.getByRole('status')).toHaveTextContent(/^לא מצאנו כאן מסכת בשם הזה\./)
      expect(screen.getByRole('status')).not.toHaveTextContent('אין מסכת')
      await userEvent.clear(input)
    }
    await userEvent.type(input, 'תמיד שלום')
    expect(screen.getByRole('status')).toHaveTextContent('איזה דף? אפשר לכתוב למשל ״תמיד כ״ז ע״א״.')
  })

  it('closes on Escape, and then empties; the arrows open it again', async () => {
    const { input } = field()
    await userEvent.type(input, 'ברכות ל')
    await userEvent.keyboard('{Escape}')
    expect(input).toHaveAttribute('aria-expanded', 'false')
    expect(input).toHaveValue('ברכות ל')
    await userEvent.keyboard('{ArrowDown}')
    expect(input).toHaveAttribute('aria-expanded', 'true')
    await userEvent.keyboard('{Escape}{Escape}')
    expect(input).toHaveValue('')
  })

  it('offers today’s daf before anything is typed, and asks for it once', async () => {
    const { went, asked, input } = field()
    expect(asked).toEqual([])
    await userEvent.click(input)
    const today = await screen.findByRole('option', { name: /הדף היומי.*ערכין י״ד ע״א/ })
    await userEvent.tab()
    expect(input).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(input)
    expect(asked).toEqual(['/api/daf-yomi'])
    fireEvent.click(today.isConnected ? today : screen.getByRole('option'))
    expect(went).toEqual(['Arakhin 14a'])
  })

  it('is an empty field when the calendar cannot be read', async () => {
    const { input } = field('Berakhot', null)
    await userEvent.click(input)
    expect(input).toHaveAttribute('aria-expanded', 'false')
    expect(options()).toEqual([])
  })

  it('speaks English in the English interface, and still reads Hebrew', async () => {
    localStorage.setItem('chavruta-lang', 'en')
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('offline'))),
    )
    const went: string[] = []
    render(
      <I18nProvider>
        <JumpTo shas={shas} onGo={(r) => went.push(r)} />
      </I18nProvider>,
    )
    const input = screen.getByRole('combobox', { name: 'Go to a daf' })
    await userEvent.type(input, 'ב״מ קיט ב')
    expect(screen.getByRole('status')).toHaveTextContent(
      'There is no such daf: Bava Metzia 119b. Bava Metzia runs from 2a to 119a.',
    )
    const list = within(screen.getByRole('listbox'))
    await userEvent.click(list.getByRole('option', { name: 'Bava Metzia 119a' }))
    expect(went).toEqual(['Bava Metzia 119a'])
  })
})

describe('on the page of a daf', () => {
  const page = (ref: string) => ({
    ref,
    work: ref.replace(/ \S+$/, ''),
    source: 'library',
    segments: [
      {
        ref: `${ref}:1`,
        texts: [{ language: 'he', version: 'v', license: 'CC-BY-SA', text: `שורה של ${ref}` }],
        commentary: [],
      },
    ],
    notes: [],
    previous: null,
    next: 'Berakhot 38a',
    attribution: [],
  })
  const json = (body: unknown, status = 200) =>
    Promise.resolve(new Response(JSON.stringify(body), { status }))

  function open() {
    const scrolled = vi.fn()
    Element.prototype.scrollIntoView = scrolled
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        const ref = new URLSearchParams(url.split('?')[1]).get('ref') ?? ''
        if (url === '/api/shas') return json(shas)
        if (url.startsWith('/api/sugya')) return json(page(ref))
        if (url.startsWith('/api/links')) return json({ ref, groups: {}, total: 0 })
        if (url.startsWith('/api/anatomy')) return json({ reason: 'no_anatomy' }, 404)
        if (url === '/api/daf-yomi') return json({ open: null })
        return json([])
      }),
    )
    const went: string[] = []
    render(
      <I18nProvider>
        <SugyaView
          initialRef="Berakhot 37a"
          onNavigate={(ref) => went.push(ref)}
          onChavruta={() => undefined}
        />
      </I18nProvider>,
    )
    return { went, scrolled }
  }
  afterEach(() => {
    delete (Element.prototype as Partial<Element>).scrollIntoView
  })

  it('opens the daf that was typed, at its beginning, and reads out its name', async () => {
    const { went, scrolled } = open()
    await screen.findByRole('heading', { name: 'ברכות ל״ז ע״א' })
    expect(scrolled).not.toHaveBeenCalled()
    await userEvent.type(screen.getByRole('combobox', { name: 'מעבר לדף' }), 'ב״מ כא{Enter}')
    await screen.findByRole('heading', { name: 'בבא מציעא כ״א ע״א' })
    await waitFor(() => expect(went).toEqual(['Bava Metzia 21a']))
    const daf = screen.getByRole('group', { name: 'בבא מציעא כ״א ע״א' })
    expect(daf).toHaveFocus()
    expect(scrolled.mock.contexts).toEqual([daf])
    // the lists below follow, for whoever would rather choose
    expect(screen.getByLabelText('חיבורים')).toHaveValue('t:Bava Metzia')
    expect(screen.getByLabelText('סוגיה')).toHaveValue('Bava Metzia 21a')
  })

  it('opens the next daf at its beginning, and leaves the focus on the button', async () => {
    const { scrolled } = open()
    await screen.findByRole('heading', { name: 'ברכות ל״ז ע״א' })
    await userEvent.click(screen.getByRole('button', { name: 'העמוד הבא' }))
    await screen.findByRole('heading', { name: 'ברכות ל״ח ע״א' })
    expect(scrolled).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'העמוד הבא' })).toHaveFocus()
  })
})
