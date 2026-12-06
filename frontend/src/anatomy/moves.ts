/**
 * The type of each move in a sugya, from the Hebrew term an anatomy gives it ("קושיא · מיתיבי").
 * The term stays as written; the type is a fixed set, so moves can be coloured, counted and
 * filtered the same way on every amud, the hand-written ones and the ones the model writes.
 */
export type MoveType =
  'source' | 'statement' | 'question' | 'challenge' | 'answer' | 'proof' | 'ruling'

export interface Move {
  id: MoveType
  he: string
  en: string
  /** what this type of move does, for the legend */
  hint: { he: string; en: string }
  /** terms that open a step's `kind` */
  terms: string[]
}

export const MOVES: Move[] = [
  {
    id: 'source',
    he: 'מקור',
    en: 'Source',
    hint: { he: 'משנה, ברייתא או פסוק שהסוגיה נשענת עליו', en: 'A mishnah, baraita or verse' },
    terms: ['משנה', 'מתניתין', 'ברייתא', 'תניא', 'פסוק', 'קרא', 'מקור'],
  },
  {
    id: 'statement',
    he: 'מימרא',
    en: 'Statement',
    hint: { he: 'דברי אמורא, שיטה או סברא', en: "An amora's statement or reasoning" },
    terms: ['מימרא', 'מודה', 'סברא', 'שיטה', 'אפשרות', 'מעשה'],
  },
  {
    id: 'question',
    he: 'שאלה',
    en: 'Question',
    hint: { he: 'שאלה פתוחה: למאי, היכי דמי, איבעיא', en: 'An open question' },
    terms: ['שאלה', 'איבעיא', 'בעיא', 'למאי', 'היכי דמי'],
  },
  {
    id: 'challenge',
    he: 'קושיא',
    en: 'Challenge',
    hint: { he: 'קושיא, מיתיבי, תיובתא', en: 'An objection or refutation' },
    terms: ['קושיא', 'קושיה', 'מיתיבי', 'תיובתא', 'וכי תימא', 'איתיביה'],
  },
  {
    id: 'answer',
    he: 'תירוץ',
    en: 'Answer',
    hint: { he: 'תירוץ, אוקימתא או דחייה של ראיה', en: 'An answer, a narrowing, a rejected proof' },
    terms: ['תירוץ', 'אוקימתא', 'דחייה', 'דחיה', 'שינויא'],
  },
  {
    id: 'proof',
    he: 'ראיה',
    en: 'Proof',
    hint: { he: 'ראיה, סייעתא או דיוק מלשון', en: 'A proof, support, or a reading of the wording' },
    terms: ['ראיה', 'סייעתא', 'תסתיים', 'דיוק', 'שמע מינה'],
  },
  {
    id: 'ruling',
    he: 'מסקנה',
    en: 'Conclusion',
    hint: { he: 'מסקנה, הלכה, סייג או תיקו', en: 'The conclusion, the ruling, a limit, or teiku' },
    terms: ['מסקנה', 'מסקנא', 'הלכה', 'סייג', 'תיקו', 'מאי הוה עלה'],
  },
]

/** The type of a step's move: from the first part of its term, else from any part; null if none. */
export function moveOf(kind: string): Move | null {
  const parts = kind.split('·').map((p) => p.trim())
  for (const part of parts) {
    const found = MOVES.find((m) => m.terms.some((term) => part.startsWith(term)))
    if (found) return found
  }
  return null
}
