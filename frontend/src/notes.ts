import type { Note } from './types'

/** A note as a screen keeps it until the page is left: a deleted one too, so that it can be brought back,
 * whatever is searched for, saved or read again in the meantime. */
export interface Kept {
  /** the same for as long as the page is open, though a note that was brought back has a new id */
  key: number
  note: Note
  deleted: boolean
  /** its text is open to be changed */
  editing: boolean
  /** names the request that brings it back, so that sending it again brings back no second one */
  undoId?: string
  /** the last reading of the page that had begun when it was changed here (merge) */
  at?: number
}

export type Change = Partial<Omit<Kept, 'key'>>

export const keep = (note: Note): Kept => ({ key: note.id, note, deleted: false, editing: false })

/** One of them as it now is. A note is never there twice: what brought it back may have been read already. */
export const change = <T extends Kept>(all: T[], key: number, now: Change): T[] =>
  all
    .filter((k) => k.key === key || k.note.id !== now.note?.id)
    .map((k) => (k.key === key ? { ...k, ...now } : k))

/** A note that was just written, first. */
export const add = (all: Kept[], note: Note, at: number): Kept[] => [
  { ...keep(note), at },
  ...all.filter((k) => k.note.id !== note.id),
]

/** The notes as the server gave them in one reading of the page, of which there can be a few at once.
 * What was changed here after it began is newer than what it says. The deleted ones stay, each in its
 * place, and so does one that is being changed. */
export function merge(all: Kept[], read: Note[], reading: number): Kept[] {
  const now = new Map(read.map((n) => [n.id, n]))
  const known = new Set(all.flatMap((k) => [k.key, k.note.id]))
  const newer = (k: Kept) => k.at !== undefined && k.at >= reading
  return [
    ...read.filter((n) => !known.has(n.id)).map(keep),
    ...all
      .filter((k) => k.deleted || k.editing || newer(k) || now.has(k.note.id))
      .map((k) => (newer(k) ? k : { ...k, note: now.get(k.note.id) ?? k.note })),
  ]
}
