/**
 * The type of each move in a sugya, from the Hebrew term an anatomy gives it ("קושיא · מיתיבי").
 * The term stays as written; the type is a fixed set, so moves can be coloured, counted and
 * filtered the same way on every amud, the hand-written ones and the ones the model writes.
 */
export type MoveType =
  'source' | 'statement' | 'question' | 'challenge' | 'rejection' | 'answer' | 'proof' | 'ruling'

export interface Move {
  id: MoveType
  he: string
  en: string
  /** what this type of move does, shown when it is chosen */
  hint: { he: string; en: string }
  /** terms that open a step's `kind`; one that is used in more than one way is left out */
  terms: string[]
}

export const MOVES: Move[] = [
  {
    id: 'source',
    he: 'מקור',
    en: 'Source',
    hint: {
      he: 'משנה, ברייתא או פסוק שהדיון עוסק בהם או נשען עליהם.',
      en: 'A mishnah, a baraita or a verse the discussion is about or rests on.',
    },
    terms: ['משנה', 'מתניתין', 'ברייתא', 'תניא', 'פסוק', 'קרא', 'מקור'],
  },
  {
    id: 'statement',
    he: 'מימרא',
    en: 'Statement',
    hint: {
      he: 'דברים שאומר אמורא, או אפשרות שהגמרא מעלה.',
      en: 'What an amora says, or a possibility the Gemara raises.',
    },
    terms: ['מימרא', 'מודה', 'סברא', 'שיטה', 'אפשרות'],
  },
  {
    id: 'question',
    he: 'שאלה',
    en: 'Question',
    hint: {
      he: 'שאלה לבירור. היא מבקשת לדעת, ולא באה לסתור.',
      en: 'Asked to find something out, not to object.',
    },
    terms: ['שאלה', 'איבעיא', 'בעיא', 'למאי', 'היכי דמי', 'מאי הוה עלה'],
  },
  {
    id: 'challenge',
    he: 'קושיא',
    en: 'Challenge',
    hint: {
      he: 'טענה נגד דברים שנאמרו, ממקור או מסברה. תיובתא היא קושיא שהדברים נדחים בגללה.',
      en: 'An argument against what was said, from a source or from reason. A teyuvta is one that defeats it.',
    },
    terms: ['קושיא', 'קושיה', 'מיתיבי', 'תיובתא', 'וכי תימא', 'איתיביה'],
  },
  {
    id: 'rejection',
    he: 'דחייה',
    en: 'Rejection',
    hint: {
      he: 'הגמרא לא מקבלת ראיה או תירוץ שהוצעו קודם.',
      en: 'A proof or an answer offered earlier is not accepted.',
    },
    terms: ['דחייה', 'דחיה'],
  },
  {
    id: 'answer',
    he: 'תירוץ',
    en: 'Answer',
    hint: {
      he: 'תשובה שמיישבת קושיא. אוקימתא היא תירוץ שמעמיד את הדברים במקרה מסוים.',
      en: 'What settles a challenge. An okimta does so by limiting the words to a certain case.',
    },
    terms: ['תירוץ', 'אוקימתא', 'שינויא'],
  },
  {
    id: 'proof',
    he: 'ראיה',
    en: 'Proof',
    hint: {
      he: 'מה שמביאים כדי לחזק דברים שנאמרו: ממקור, או מדיוק בלשונו.',
      en: 'Brought to support what was said: from a source, or from its exact wording.',
    },
    terms: ['ראיה', 'סייעתא', 'דיוק'],
  },
  {
    id: 'ruling',
    he: 'מסקנה',
    en: 'Conclusion',
    hint: {
      he: 'סוף הדיון: מסקנה או הלכה, או תיקו, כשהשאלה נשארת פתוחה.',
      en: 'Where the discussion ends: a conclusion or a ruling, or teiku, when the question stays open.',
    },
    terms: ['מסקנה', 'מסקנא', 'הלכה', 'תיקו'],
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
