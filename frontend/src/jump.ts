import type { Shas } from './types'
import { hebrewNumeral } from './ui'

/**
 * Reads a place the way a learner types it ("ב״מ כא", "ברכות לז ב", "Berakhot 37b") against the list
 * of tractates and amudim the app already has, so it is instant and a guest has it too.
 */

type Tractate = Shas['tractates'][number]
type Side = 'a' | 'b'

export type Option =
  | { kind: 'tractate'; tractate: Tractate }
  | { kind: 'amud'; tractate: Tractate; amud: string; ref: string }

export interface Reading {
  options: Option[]
  /** a daf was typed that these tractates do not have */
  missing?: { tractates: Tractate[]; daf: number; side: Side | null }
  /** no tractate goes by this name */
  unknown?: boolean
  /** the tractate is clear, and what was typed after it is not a daf */
  unread?: Tractate
}

/**
 * Other spellings and the abbreviations in common use. Any beginning of a name is understood without
 * being listed ("סנה", "ב מציעא", "Sanh", "B Metz"), so only what is not a beginning is here.
 */
const ALIASES: Record<string, string[]> = {
  Berakhot: ['berachot', 'berakhos', 'berachos', 'brachot', 'brachos', 'brakhot'],
  Shabbat: ['shabbos', 'shabbath', 'shabat'],
  Eruvin: ['ערובין', 'eiruvin', 'erubin'],
  Pesachim: ['pesahim', 'psachim', 'psahim'],
  'Rosh Hashanah': ['רה', 'rh', 'rosh hashana'],
  Yoma: ['yuma'],
  Sukkah: ['sukka', 'succah', 'succa'],
  Beitzah: ['beitza', 'betzah', 'betza', 'beitsah'],
  Taanit: ['taanis', 'taanith'],
  Megillah: ['מגלה', 'megilla', 'megila'],
  'Moed Katan': ['מוק', 'מק', 'mk', 'moed kattan', 'moed qatan'],
  Chagigah: ['hagigah', 'hagiga', 'chagiga'],
  Yevamot: ['yevamos', 'yebamot', 'yevamoth'],
  Ketubot: ['ketubos', 'kesubos', 'ketuvot', 'kesuvos', 'ketuboth'],
  Sotah: ['sota'],
  Gittin: ['גטין', 'gitin'],
  Kiddushin: ['קדושין', 'kidushin', 'qiddushin'],
  'Bava Kamma': ['בק', 'bk', 'bava kama', 'baba kamma', 'baba kama', 'bava qamma'],
  'Bava Metzia': ['במ', 'bm', 'bava metziah', 'bava metsia', 'baba metzia', 'baba mezia'],
  'Bava Batra': ['בב', 'bb', 'bava basra', 'baba batra', 'baba basra', 'bava bathra'],
  Makkot: ['makkos', 'makot', 'makos', 'makkoth'],
  Shevuot: ['shevuos', 'shavuot', 'shavuos', 'shvuot'],
  'Avodah Zarah': ['עז', 'az', 'avoda zara', 'avodah zara', 'avoda zarah'],
  Horayot: ['horayos', 'horaiyot'],
  Zevachim: ['zevahim', 'zvachim'],
  Menachot: ['menachos', 'menahot'],
  Chullin: ['hullin', 'chulin', 'hulin'],
  Bekhorot: ['bechorot', 'bechoros', 'bekhoros'],
  Arakhin: ['עירכין', 'arachin', 'erchin'],
  Temurah: ['temura'],
  Keritot: ['kerisos', 'krisos', 'kritot', 'kerithot'],
  Meilah: ['meila'],
  Niddah: ['נידה', 'nidda', 'nida'],
}

/** Words that may come before the tractate, and before the daf, and add nothing. */
const LEADING = new Set(
  'מסכת מס גמרא בבלי תלמוד tractate masechet masekhet maseches masechta talmud bavli gemara'.split(
    ' ',
  ),
)
const DAF_WORDS = new Set(['דף', 'daf'])
const SIDE_WORDS = new Set(['עמוד', 'עמ', 'ע', 'amud', 'side'])
const SIDES: Record<string, Side> = {
  א: 'a',
  עא: 'a',
  a: 'a',
  aleph: 'a',
  alef: 'a',
  ב: 'b',
  עב: 'b',
  b: 'b',
  bet: 'b',
  beis: 'b',
}
/** "לז." and "לז:", as print tells the sides of a daf apart; stand-ins no keyboard types */
const DOT = '\ue000'
const COLON = '\ue001'
/** the dot or colon that says the side, whatever closes the citation after it: "(ברכות לז:)." */
const MARK_AT_END = /\s*([.:])[^\p{L}\p{N}]*$/u
/** a line, as in "berakhot 37b:5": the amud is enough */
const LINE_AT_END = /([ab]):\d+(?:[:-]\d+)*[^\p{L}\p{N}]*$/u

/** a word that is still being typed: "עמו", on the way to "עמוד" */
const onTheWay = (word: string, to: Iterable<string>) => [...to].some((w) => w.startsWith(word))

/** The words that were typed, without vowels, quotation marks, geresh and gershayim. */
function words(typed: string): string[] {
  return typed
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[\u05f3\u05f4'"\u2018\u2019\u201a\u201c\u201d\u201e`\u00b4]/g, '')
    .replace(/[\u0591-\u05bd\u05bf-\u05c7]/g, '')
    .trim()
    .replace(LINE_AT_END, '$1')
    .replace(MARK_AT_END, (_, mark) => ` ${mark === '.' ? DOT : COLON}`)
    .replace(/[^\p{L}\p{N}\ue000\ue001]+/gu, ' ')
    .replace(/(\p{L})(\d)/gu, '$1 $2')
    .replace(/(\d)(\p{L})/gu, '$1 $2')
    .split(' ')
    .filter(Boolean)
}

const FINALS: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }
const letters = (s: string) => s.replace(/[ךםןףץ]/g, (c) => FINALS[c] ?? c)

/** Every number a daf can have, by its letters without marks: "לז" -> 37. */
const NUMERALS = new Map(
  Array.from(
    { length: 200 },
    (_, i) => [hebrewNumeral(i + 1).replace(/[׳״]/g, ''), i + 1] as const,
  ),
)

interface Daf {
  /** null: only the tractate was typed so far */
  n: number | null
  side: Side | null
  /** the numeral is still being typed: it could go on to be another one */
  begins: string
}

/** The words after the tractate as a daf; null if they are not one. */
function dafOf(rest: string[]): Daf | null {
  const left = [...rest]
  while (left[0] && DAF_WORDS.has(left[0])) left.shift()
  const first = left.shift()
  if (first === undefined || first === DOT || first === COLON)
    return left.length ? null : { n: null, side: null, begins: '' }
  const begins = letters(first)
  const n = /^\d{1,3}$/.test(first) ? Number(first) : (NUMERALS.get(begins) ?? null)
  if (n === null)
    return !left.length && onTheWay(first, DAF_WORDS) ? { n: null, side: null, begins: '' } : null
  const mark = left.at(-1)
  const marked = mark === DOT ? 'a' : mark === COLON ? 'b' : null
  if (marked) left.pop()
  if (left.length > 1 && left[0] && SIDE_WORDS.has(left[0])) left.shift()
  const word = left.shift()
  if (left.length) return null
  if (word === undefined) return { n, side: marked, begins }
  const side = SIDES[word] ?? null
  if (side === null && !onTheWay(word, [...SIDE_WORDS, ...Object.keys(SIDES)])) return null
  return { n, side, begins }
}

/** How well what was typed names a tractate: 0 its whole name, then beginnings of it; null not at all. */
function rank(typed: string[], tractate: Tractate): number | null {
  const names = [
    tractate.he_title,
    tractate.title.toLowerCase(),
    ...(ALIASES[tractate.title] ?? []),
  ]
  let best: number | null = null
  const better = (r: number) => {
    if (best === null || r < best) best = r
  }
  for (const name of names) {
    const own = name.split(' ')
    const begins = (from: number) =>
      typed.length <= own.length - from && typed.every((w, i) => own[from + i]?.startsWith(w))
    if (name === typed.join(' ')) better(0)
    else if (begins(0)) better(typed.length > 1 ? 1 : 2)
    // "מציעא כ״א": a name by its second word
    else if (own.length > 1 && (typed[0]?.length ?? 0) > 1 && begins(1)) better(3)
  }
  return best
}

const amudOf = (tractate: Tractate, amud: string): Option => ({
  kind: 'amud',
  tractate,
  amud,
  ref: `${tractate.title} ${amud}`,
})

function amudim(tractate: Tractate, daf: Daf): { exact: Option[]; more: Option[] } {
  if (daf.n === null) return { exact: [], more: tractate.amudim.map((a) => amudOf(tractate, a)) }
  const exact: Option[] = []
  const more: Option[] = []
  for (const a of tractate.amudim) {
    const n = Number.parseInt(a, 10)
    if (n === daf.n && (daf.side === null || a.endsWith(daf.side))) exact.push(amudOf(tractate, a))
    else if (n !== daf.n && daf.side === null) {
      const written = /\d/.test(daf.begins) ? String(n) : hebrewNumeral(n).replace(/[׳״]/g, '')
      if (written.startsWith(daf.begins)) more.push(amudOf(tractate, a))
    }
  }
  return { exact, more }
}

/**
 * What was typed, as places to choose from, the likeliest first. `here` is the tractate on the page:
 * a daf with no tractate ("לח ב") is read in it, and comes first when its side was typed too. When what
 * was typed fits more than one tractate, all of them are given and none is guessed.
 */
export function readPlace(typed: string, tractates: Tractate[], here?: string): Reading {
  let all = words(typed)
  while (all[0] && LEADING.has(all[0])) all = all.slice(1)
  if (!all.length || all.every((w) => w === DOT || w === COLON)) return { options: [] }

  const found: { rank: number; tractate: Tractate; daf: Daf }[] = []
  let unread: Tractate | undefined
  for (let k = Math.min(all.length, 3); k > 0; k--) {
    const daf = dafOf(all.slice(k))
    for (const tractate of tractates) {
      const r = rank(all.slice(0, k), tractate)
      if (r === null) continue
      if (daf) found.push({ rank: r, tractate, daf })
      else if (r === 0) unread ??= tractate
    }
  }
  found.sort((a, b) => a.rank - b.rank)
  // a whole name with a daf after it is no longer a beginning of another name
  const whole = found.filter((f) => f.rank === 0 && f.daf.n !== null)
  const begun = found.filter((f) => f.rank < 3)
  const fits = whole.length ? whole : begun.length ? begun : unread ? [] : found

  const only = fits.length === 1 ? fits[0] : undefined
  const options: Option[] = []
  for (const f of fits) {
    if (f.daf.n !== null) options.push(...amudim(f.tractate, f.daf).exact)
    else if (f === only && f.rank === 0) options.push(...amudim(f.tractate, f.daf).more)
    else options.push({ kind: 'tractate', tractate: f.tractate })
  }
  if (only && only.daf.n !== null) options.push(...amudim(only.tractate, only.daf).more)

  const page = tractates.find((x) => x.title === here)
  const inPage = page && dafOf(all)
  if (page && inPage && inPage.n !== null) {
    const { exact, more } = amudim(page, inPage)
    // "נד ע״ב" has its side, so it is a place in this tractate before it is the beginning of another's
    // name and a daf there (נדרים ע״ב). A whole name still comes first: "עז ב" is also עבודה זרה ב
    if (inPage.side && !whole.length) options.unshift(...exact)
    else options.push(...exact, ...(fits.length ? [] : more))
    if (!options.length && !fits.length)
      return { options: near(page, inPage.n), missing: { tractates: [page], ...pick(inPage) } }
  }

  const seen = new Set<string>()
  const each = options.filter((o) => {
    const id = o.kind === 'amud' ? o.ref : o.tractate.title
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
  if (each.length) return { options: each }
  const first = fits[0]
  if (first)
    return {
      options: only ? near(only.tractate, first.daf.n) : [],
      missing: { tractates: [...new Set(fits.map((f) => f.tractate))], ...pick(first.daf) },
    }
  if (unread) return { options: [], unread }
  // "מסכ", on the way to "מסכת"; or "דף" alone
  const early = (all.length === 1 && onTheWay(all[0] ?? '', LEADING)) || dafOf(all)?.n === null
  return early ? { options: [] } : { options: [], unknown: true }
}

const pick = (daf: Daf) => ({ daf: daf.n ?? 0, side: daf.side })

/** The other side of a daf that has only one: "ס״ד ע״א" for "ס״ד ע״ב". */
const near = (tractate: Tractate, daf: number | null): Option[] =>
  tractate.amudim.filter((a) => Number.parseInt(a, 10) === daf).map((a) => amudOf(tractate, a))
