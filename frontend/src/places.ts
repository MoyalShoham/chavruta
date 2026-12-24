import { BOOKS, BUILT_ON, MISHNAH, TRACTATES } from './names'
import type { Lang } from './types'
import { hebrewNumeral } from './ui'

/** A book's name in Hebrew, or null for one the app has no Hebrew name for. */
export function bookName(title: string): string | null {
  const own = TRACTATES[title] ?? BOOKS[title]
  if (own) return own
  for (const { opens, he } of BUILT_ON) {
    const base = title.startsWith(opens) ? bookName(title.slice(opens.length)) : null
    if (base) return he + base
  }
  const tractate = title.startsWith(MISHNAH.opens) && TRACTATES[title.slice(MISHNAH.opens.length)]
  return tractate ? MISHNAH.he + tractate : null
}

/** Whether a book is cited by daf and amud: a tractate of the Bavli, or Rashi or Tosafot on one. */
function byDaf(title: string): boolean {
  if (title in TRACTATES) return true
  return BUILT_ON.some(
    ({ opens }) => title.startsWith(opens) && title.slice(opens.length) in TRACTATES,
  )
}

const REF = /^(.+?) (\d.*)$/
const DAF = /^(\d+)([ab])?((?::\d+)*)$/
const UNITS = /^\d+(?::\d+)*$/

const side = (s: string | undefined) => (s ? ` ${s === 'a' ? 'ע״א' : 'ע״ב'}` : '')

/** "37b:5:2" -> "ל״ז ע״ב, שורה 5, דיבור 2"; null if it is not a daf */
function dafLabel(at: string): string | null {
  const m = DAF.exec(at)
  if (!m) return null
  const [line, comment] = (m[3] ?? '').split(':').slice(1)
  return (
    hebrewNumeral(Number(m[1])) +
    side(m[2]) +
    (line ? `, שורה ${line}` : '') +
    (comment ? `, דיבור ${comment}` : '')
  )
}

/** where in the book, in Hebrew; null if it is written in a way this does not know */
function whereLabel(at: string, daf: boolean): string | null {
  const [from = '', to, ...more] = at.split('-')
  if (more.length) return null
  const one = (x: string) =>
    daf
      ? dafLabel(x)
      : UNITS.test(x)
        ? x.split(':').map(Number).map(hebrewNumeral).join(', ')
        : null
  const start = one(from)
  if (start === null || to === undefined) return start
  if (daf && /^[ab]$/.test(to)) return `${start}–${side(to).trim()}`
  if (daf && /^\d+$/.test(to) && from.includes(':'))
    return from.split(':').length === 2
      ? `${start.replace('שורה', 'שורות')}–${to}`
      : `${start}–${to}`
  const end = one(to)
  if (end === null) return null
  return !daf && /^\d+$/.test(to) ? `${start}–${end}` : `${start} – ${end}`
}

/**
 * A reference as the learner reads it: "Berakhot 37b:5" -> "ברכות ל״ז ע״ב, שורה 5". In English, or
 * for a book with no Hebrew name here, it is the reference as it is.
 */
export function placeLabel(ref: string, lang: Lang): string {
  if (lang !== 'he') return ref
  const m = REF.exec(ref)
  if (!m) return bookName(ref) ?? ref
  const [, title = '', at = ''] = m
  const name = bookName(title)
  const where = name && whereLabel(at, byDaf(title))
  return where ? `${name} ${where}` : ref
}

/** The section a segment ref belongs to: "Berakhot 2a:3" -> "Berakhot 2a". */
export function sectionOf(ref: string): string {
  const i = ref.indexOf(':')
  return i === -1 ? ref : ref.slice(0, i)
}

const ORDER = new Map([...Object.keys(TRACTATES), ...Object.keys(BOOKS)].map((x, i) => [x, i]))

export interface Place {
  /** the book: "Berakhot" */
  book: string
  /** the daf or chapter: "Berakhot 37b" */
  section: string
  /** the line in it, as it is written: "5"; null for the whole of it */
  line: string | null
  /** where it stands among the others: the Shas first and in its order, then daf by daf */
  order: number[]
}

/** A reference taken apart, to put notes side by side the way the books are. */
export function placeOf(ref: string): Place {
  const section = sectionOf(ref)
  const line = section.length < ref.length ? ref.slice(section.length + 1) : null
  const m = REF.exec(section)
  const [, book = section, at = ''] = m ?? []
  const n = DAF.exec(at)
  return {
    book,
    section,
    line,
    order: [
      ORDER.get(book) ?? ORDER.size,
      Number.parseInt(at, 10) || 0,
      n?.[2] === 'b' ? 1 : 0,
      ...(line ?? '').split(/\D+/).filter(Boolean).map(Number),
    ],
  }
}

/** Compares two places by where they stand in the books. */
export function byPlace(a: Place, b: Place): number {
  for (let i = 0; i < Math.max(a.order.length, b.order.length); i++) {
    const d = (a.order[i] ?? -1) - (b.order[i] ?? -1)
    if (d) return d
  }
  return a.section.localeCompare(b.section)
}
