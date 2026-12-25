import { placeLabel } from '../places'
import { moveOf, type MoveType } from './moves'
import type { Anatomy, Step } from './types'

/** What each type of move is asked about. It names the type and says nothing of the step's content. */
const ASKS: Partial<Record<MoveType, string>> = {
  source: 'מה נאמר במקור הזה?',
  question: 'מה השאלה?',
  challenge: 'מה הקושיא?',
  rejection: 'מה הדחייה?',
  answer: 'מה התירוץ?',
  proof: 'מה הראיה?',
  ruling: 'מה המסקנה?',
}
const ASKS_ANY = 'מה נאמר כאן?'
/** The terms of a type that its question does not fit: a possibility is not the question it is weighed
 * in, and a teiku is no conclusion. */
const NOT_ASKED: Partial<Record<MoveType, string>> = { question: 'אפשרות', ruling: 'תיקו' }

/** The question for a term. One with no type is asked about in words that are true of any step. */
function asks(kind: string): string {
  const type = moveOf(kind)?.id
  if (!type || (NOT_ASKED[type] && kind.includes(NOT_ASKED[type]))) return ASKS_ANY
  return ASKS[type] ?? ASKS_ANY
}

/** as the server takes them (CardIn in api.py) */
export const FRONT_MAX = 1000
export const BACK_MAX = 2000

/** The line of a step, by its reference: where its card opens. */
export const stepRef = (anatomy: Anatomy, step: Step) => `${anatomy.ref}:${step.line}`

/**
 * A review card from a step, in the step's own words: asked by its title, its speaker and its type of
 * move; answered by its explanation and the words it quotes from the daf. Nothing is added but the
 * question itself, one of a few fixed ones, and no model is asked. The card is in Hebrew in either
 * language of the app, as the anatomy is.
 */
export function cardOf(anatomy: Anatomy, step: Step): { front: string; back: string } {
  const front = [step.title, `${step.who} · ${step.kind}`, asks(step.kind)].join('\n')
  const place = placeLabel(stepRef(anatomy, step), 'he')
  // words of the daf are quoted whole or not at all
  const quoted = [step.mark, step.short].map((words) => `${step.gloss}\n״${words}״ (${place})`)
  const back = quoted.find((x) => x.length <= BACK_MAX) ?? `${step.gloss}\n(${place})`
  return { front, back }
}
