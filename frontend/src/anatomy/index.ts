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
