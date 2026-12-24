/**
 * The type of each move in a sugya, from the Hebrew term an anatomy gives it ("קושיא · מיתיבי").
 * The term stays as written; the type is a fixed set, so moves can be coloured, counted and
 * filtered the same way on every amud, the hand-written ones and the ones the model writes.
 *
 * No label is better than a doubtful one: a term gets a type only if it always means that type of
 * move. Any other is drawn grey, with its own name, and a learner is told nothing untrue.
 */
export type MoveType =
  'source' | 'statement' | 'question' | 'challenge' | 'rejection' | 'answer' | 'proof' | 'ruling'

export interface Move {
  id: MoveType
  he: string
  en: string
  /** what this type of move does, shown when it is chosen */
  hint: { he: string; en: string }
  /** the terms that say it, matched as whole words at the start of a part of a step's `kind` */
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
      he: 'דברים שאומר אמורא.',
      en: 'What an amora says.',
    },
    terms: ['מימרא', 'מודה'],
  },
  {
    id: 'question',
    he: 'שאלה',
    en: 'Question',
    hint: {
      he: 'שאלה לבירור. היא מבקשת לדעת, ולא באה לסתור. גם כל אפשרות שהגמרא בודקת בתוך השאלה היא חלק ממנה.',
      en: 'Asked to find something out, not to object. Each possibility the Gemara weighs within the question is part of it.',
    },
    terms: ['שאלה', 'איבעיא', 'בעיא', 'למאי', 'היכי דמי', 'מאי הוה עלה', 'אפשרות'],
  },
  {
    id: 'challenge',
    he: 'קושיא',
    en: 'Challenge',
    hint: {
      he: 'טענה נגד דברים שנאמרו, ממקור או מסברה. תיובתא היא קושיא שהדברים נדחים בגללה.',
      en: 'An argument against what was said, from a source or from reason. A teyuvta is one that defeats it.',
    },
    // "if you say…, but a baraita teaches…" closes off an answer; alone, "if you say" may open one
    terms: ['קושיא', 'קושיה', 'מיתיבי', 'תיובתא', 'איתיביה', 'וכי תימא · ברייתא'],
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
      he: 'מה שמביאים כדי לחזק דברים שנאמרו.',
      en: 'Brought to support what was said.',
    },
    // a baraita that is brought as support, unlike "תניא" alone
    terms: ['ראיה', 'סייעתא', 'תניא נמי הכי', 'תניא כוותיה'],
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

/**
 * Terms that look like one of the above and are not, or that are used in more than one way: a
 * halakhah given to Moses at Sinai is a source of a law, not where a discussion ends; reading the
 * wording closely may support or object.
 */
const NO_TYPE = ['הלכה למשה מסיני', 'וכי תימא', 'דיוק']

const words = (s: string) =>
  s
    .replace(/[^א-ת·\s]/g, '')
    .replace(/·/g, ' · ')
    .split(/\s+/)
    .filter(Boolean)

/** Every term with its type, the longest first, so "תניא נמי הכי" is read before "תניא". */
const TERMS: { term: string[]; move: Move | null }[] = [
  ...MOVES.flatMap((move) => move.terms.map((term) => ({ term: words(term), move }))),
  ...NO_TYPE.map((term) => ({ term: words(term), move: null })),
].sort((a, b) => b.term.length - a.term.length)

/**
 * The type of a step's move, or null if its term has none: from the first part of the term ("קושיא
 * · מיתיבי"), else from the next one. A part that is known to have no type ends the reading.
 */
export function moveOf(kind: string): Move | null {
  const all = words(kind)
  for (let at = 0; at >= 0 && at < all.length;) {
    const found = TERMS.find(({ term }) => term.every((w, i) => all[at + i] === w))
    if (found) return found.move
    const next = all.indexOf('·', at)
    at = next < 0 ? -1 : next + 1
  }
  return null
}
