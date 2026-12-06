import { bavaBatra6a } from './bavaBatra6a'
import { bavaBatra6b } from './bavaBatra6b'
import { bavaMetzia94a } from './bavaMetzia94a'
import { berakhot37b } from './berakhot37b'
import type { Anatomy } from './types'

/** The amudim that have an anatomy, written by hand. */
const ALL: Anatomy[] = [berakhot37b, bavaBatra6a, bavaBatra6b, bavaMetzia94a]

const BY_REF = new Map(ALL.map((a) => [a.ref, a]))

export function anatomyOf(ref: string | undefined): Anatomy | undefined {
  return ref ? BY_REF.get(ref) : undefined
}

export const anatomies: readonly Anatomy[] = ALL

/** The tractates that have an anatomy, by their Hebrew names, for links that show before /api/shas. */
const HE_TRACTATES: Record<string, string> = {
  Berakhot: 'ברכות',
  'Bava Batra': 'בבא בתרא',
  'Bava Metzia': 'בבא מציעא',
}

/** "Berakhot 37b" -> ["Berakhot", "37b"] */
export function splitRef(ref: string): [string, string] | null {
  const m = /^(.+) (\d+[ab])$/.exec(ref)
  return m ? [m[1]!, m[2]!] : null
}

export function tractateHe(title: string): string | undefined {
  return HE_TRACTATES[title]
}
