import {
  box,
  callout,
  dot,
  grad,
  leader,
  P,
  poly,
  r1,
  rnd,
  seg,
  sideText,
  tag,
  tones,
  trough,
  type Mats,
  type Pt,
  type Vec3,
} from './iso'
import type { Anatomy, Figure, FigureState, Readout, ReadoutRow, Step } from './types'

/* Bava Metzia 94a, lines 2-14: stipulating against the Torah, and a condition that cannot be kept. */

const steps: Step[] = [
  {
    line: 2,
    lane: 'c',
    kind: 'משנה',
    who: 'המשנה',
    set: { op: 'meir', kind: 'shomer', order: 'before', can: 'yes' },
    title: 'שומר יכול להתנות',
    short: 'מתנה שומר חנם להיות פטור משבועה',
    mark: 'מתנה שומר חנם להיות פטור משבועה והשואל להיות פטור מלשלם נושא שכר והשוכר להיות פטורין משבועה ומלשלם כל המתנה על מה שכתוב בתורה תנאו בטל',
    gloss:
      'כל שומר יכול להתנות מראש שיהיה פטור ממה שהתורה מחייבת אותו: שומר חנם משבועה, שואל מתשלום, שומר שכר ושוכר משבועה ומתשלום. ומיד אחר כך המשנה אומרת: כל המתנה על מה שכתוב בתורה, תנאו בטל. איך שני הדברים מסתדרים? בזה עוסקת הגמרא.',
    rashi: ['2:1'],
    tosafot: [],
  },
  {
    line: 3,
    lane: 'c',
    kind: 'משנה',
    who: 'המשנה',
    set: { op: 'meir', kind: 'plain', order: 'before', can: 'yes' },
    title: 'שני כללים בתנאים',
    short: 'וכל תנאי שיש מעשה בתחילתו תנאו בטל',
    mark: 'וכל תנאי שיש מעשה בתחילתו תנאו בטל וכל שאפשר לו לקיימו בסופו והתנה עמו מתחילתו תנאו קיים',
    gloss:
      'עוד שני כללים: תנאי שהמעשה נאמר לפניו, תנאו בטל והמעשה קיים. רש״י: כמו ״הרי מעשה זה שלך אם תעשה כך״, ולא כמו תנאי בני גד ובני ראובן, שבו התנאי קודם. ותנאי שאפשר לקיים בסוף, והתנה עליו בתחילה, קיים. ואם אי אפשר לקיימו? הגמרא בסוף.',
    rashi: ['3:1', '3:2', '3:3'],
    tosafot: [],
  },
  {
    line: 4,
    lane: 'b',
    kind: 'קושיא',
    who: 'הגמרא',
    title: 'הרי זה נגד התורה!',
    short: 'אמאי? מתנה על מה שכתוב בתורה הוא',
    mark: 'אמאי מתנה על מה שכתוב בתורה הוא וכל המתנה על מה שכתוב בתורה תנאו בטל',
    gloss:
      'למה השומר יכול להיפטר? התורה קבעה מה כל שומר חייב, והוא מתנה הפוך ממה שכתוב בתורה. והמשנה עצמה אומרת שתנאי כזה בטל.',
    rashi: [],
    tosafot: [],
  },
  {
    line: 5,
    lane: 'a',
    kind: 'תירוץ',
    who: 'הגמרא',
    set: { op: 'yehuda', kind: 'shomer', order: 'before', can: 'yes' },
    title: 'זו שיטת ר׳ יהודה',
    short: 'הא מני ר׳ יהודה היא… בדבר שבממון תנאו קיים',
    mark: "הא מני ר' יהודה היא דאמר בדבר שבממון תנאו קיים",
    gloss:
      'המשנה כשיטת ר׳ יהודה: בדבר שבממון, תנאי נגד התורה קיים, כי אדם יכול לוותר על ממון שמגיע לו. החיובים של השומרים הם ממון, ולכן הבעלים יכולים לוותר עליהם.',
    rashi: [],
    tosafot: [],
  },
  {
    line: 5,
    lane: 'a',
    kind: 'ברייתא',
    who: 'ר׳ מאיר ור׳ יהודה',
    set: { op: 'meir', kind: 'mamon', order: 'before', can: 'yes' },
    title: 'שאר, כסות ועונה',
    short: 'על מנת שאין ליך עלי שאר כסות ועונה',
    mark: 'האומר לאשה הרי את מקודשת לי על מנת שאין ליך עלי שאר כסות ועונה הרי זו מקודשת ותנאו בטל דברי ר"מ',
    gloss:
      'המקור למחלוקת: המקדש אשה על מנת שלא יהיה חייב לה מזון, בגדים ועונה. ר׳ מאיר: מקודשת, והתנאי בטל, כי הוא נגד התורה. ר׳ יהודה: בדבר שבממון, תנאו קיים. רש״י: הממון כאן הוא שאר וכסות.',
    rashi: ['5:1'],
    tosafot: [],
  },
  {
    line: 6,
    lane: 'b',
    kind: 'קושיא',
    who: 'הגמרא',
    title: 'והסיפא כר׳ מאיר?',
    short: 'אימא סיפא… אתאן לר״מ',
    mark: 'ומי מצית מוקמת לה כר\' יהודה אימא סיפא כל המתנה על מה שכתוב בתורה תנאו בטל אתאן לר"מ',
    gloss:
      'אם המשנה כר׳ יהודה, איך היא אומרת אחר כך ״כל המתנה על מה שכתוב בתורה תנאו בטל״, כלשון ר׳ מאיר?',
    rashi: [],
    tosafot: [],
  },
  {
    line: 6,
    lane: 'a',
    kind: 'תירוץ',
    who: 'הגמרא',
    set: { op: 'yehuda', kind: 'other', order: 'before', can: 'yes' },
    title: 'הסיפא בדבר שאינו ממון',
    short: 'וסיפא בדבר שאינו של ממון',
    mark: "הא לא קשיא לעולם ר' יהודה היא וסיפא בדבר שאינו של ממון",
    gloss:
      'גם הסיפא כר׳ יהודה: היא עוסקת בדבר שאינו ממון, כמו עונה. בזה גם ר׳ יהודה מודה שהתנאי בטל.',
    rashi: [],
    tosafot: [],
  },
  {
    line: 7,
    lane: 'b',
    kind: 'קושיא',
    who: 'הגמרא',
    set: { op: 'meir', kind: 'shomer', order: 'after', can: 'yes' },
    title: 'מעשה לפני התנאי: זה ר׳ מאיר',
    short: 'מאן שמעת ליה דאית ליה הא סברא? ר״מ',
    mark: 'אימא סיפא כל תנאי שיש בו מעשה בתחילתו תנאו בטל מאן שמעת ליה דאית ליה הא סברא ר"מ',
    gloss:
      'אבל הכלל הבא במשנה, שתנאי שהמעשה קודם לו בטל, הוא שיטת ר׳ מאיר, כמו שאמר אבא חלפתא בשמו: תנאי קודם למעשה, הרי זה תנאי; מעשה קודם לתנאי, אינו תנאי. אז המשנה בכל זאת כר׳ מאיר. תוספות: מכאן משמע שחכמים חולקים על ר׳ מאיר בזה, ולא כמו שפירש רש״י בגיטין שגם הם מודים.',
    rashi: [],
    tosafot: ['7:1'],
    tosafotNote: 'חולק על רש״י בגיטין',
  },
  {
    line: 8,
    lane: 'c',
    kind: 'מסקנא',
    who: 'הגמרא',
    set: { op: 'meir', kind: 'shomer', order: 'before', can: 'yes' },
    title: 'השומר מעולם לא התחייב',
    short: 'שאני הכא דמעיקרא לא שעבד נפשיה',
    mark: 'אלא כולה ר"מ היא ושאני הכא דמעיקרא לא שעבד נפשיה',
    gloss:
      'כל המשנה כר׳ מאיר. השומר לא עוקר את מה שכתוב בתורה: הוא מעולם לא קיבל עליו את דין השומר שבתורה. רש״י: הוא אמר ״איני רוצה להיות שומר שלך אלא כך״, ונעשה שומר רק כשמשך את הבהמה, אחרי שכבר התנה. אבל המקדש אשה, ברגע שאמר ״הרי את מקודשת לי״ היא מקודשת לגמרי, כי אין אישות לחצאין, ולכן התנאי שלו נגד התורה.',
    rashi: ['8:1'],
    tosafot: [],
  },
  {
    line: 9,
    lane: 'a',
    kind: 'מימרא',
    who: 'שמואל',
    title: 'שומר שמחמיר על עצמו',
    short: 'מתנה שומר שכר להיות כשואל… בשקנו מידו',
    mark: 'תנא ומתנה שומר שכר להיות כשואל במאי בדברים אמר שמואל בשקנו מידו',
    gloss:
      'ברייתא: שומר שכר יכול גם להחמיר על עצמו ולהתחייב כשואל, גם באונסים. בדיבור בלבד? רש״י: בתמיה, דיבור לא מחייב. שמואל: כשעשו קניין.',
    rashi: ['9:1'],
    tosafot: [],
  },
  {
    line: 10,
    lane: 'b',
    kind: 'מימרא',
    who: 'ר׳ יוחנן',
    title: 'גם בלי קניין',
    short: 'בההיא הנאה דקא נפיק ליה קלא דאיניש מהימנא הוא',
    mark: "ור' יוחנן אמר אפילו תימא בשלא קנו מידו בההיא הנאה דקא נפיק ליה קלא דאיניש מהימנא הוא גמיר ומשעבד נפשיה",
    gloss:
      'ר׳ יוחנן: גם בלי קניין. ההנאה שיוצא לו שם של אדם נאמן שווה לו, ובשבילה הוא מתחייב בלב שלם.',
    rashi: [],
    tosafot: [],
  },
  {
    line: 11,
    lane: 'a',
    kind: 'מימרא',
    who: 'רב טבלא בשם רב',
    set: { imp: 'ybt', kind: 'plain', order: 'before', can: 'no' },
    title: 'הסיפא של המשנה היא ר׳ יהודה בן תימא',
    short: 'זו דברי רבי יהודה בן תימא',
    mark: 'אמר רב טבלא אמר רב זו דברי רבי יהודה בן תימא אבל חכמים אומרים אע"פ שאי אפשר לו לקיימו בסופו והתנה עליו מתחילתו תנאו קיים',
    gloss:
      'המשנה אמרה ״כל שאפשר לו לקיימו… תנאו קיים״. רש״י: משמע שאם אי אפשר לקיימו, תנאו בטל. רב: זו שיטת ר׳ יהודה בן תימא. לפי חכמים גם תנאי שאי אפשר לקיים הוא תנאי קיים.',
    rashi: ['11:1'],
    tosafot: [],
  },
  {
    line: 12,
    lane: 'b',
    kind: 'ברייתא',
    who: 'חכמים',
    set: { imp: 'rabanan', kind: 'plain', order: 'before', can: 'no' },
    title: 'גט על מנת שתעלי לרקיע',
    short: 'הרי זה גיטך ע״מ שתעלי לרקיע',
    mark: 'הרי זה גיטך ע"מ שתעלי לרקיע על מנת שתרדי לתהום על מנת שתבלעי קנה של מאה אמה על מנת שתעברי את הים הגדול ברגליך נתקיים התנאי הרי זה גט לא נתקיים התנאי אינו גט',
    gloss:
      'המקור: הנותן גט על מנת שתעלה לרקיע, תרד לתהום, תבלע קנה של מאה אמה או תעבור את הים ברגליה. לפי חכמים התנאי מחזיק: אם התקיים, זה גט; ואם לא, אינו גט.',
    rashi: [],
    tosafot: [],
  },
  {
    line: 13,
    lane: 'a',
    kind: 'ברייתא',
    who: 'ר׳ יהודה בן תימא',
    set: { imp: 'ybt', kind: 'plain', order: 'before', can: 'no' },
    title: 'אינו אלא כמפליגה',
    short: 'אינו אלא כמפליגה וכשר',
    mark: 'רבי יהודה בן תימא אומר כזה גט כלל א"ר יהודה בן תימא כל שאי אפשר לו לקיימו בסופו והתנה עליו מתחילתו אינו אלא כמפליגה וכשר',
    gloss:
      'ר׳ יהודה בן תימא: זה גט. תנאי שאי אפשר לקיים אינו תנאי אמיתי. רש״י: אין בלבו שום תנאי, הוא רק מקניט אותה ודוחה אותה בדברים. לכן התנאי בטל והגט כשר.',
    rashi: ['13:1'],
    tosafot: [],
  },
  {
    line: 14,
    lane: 'c',
    kind: 'הלכה',
    who: 'רב נחמן בשם רב',
    set: { imp: 'ybt', kind: 'plain', order: 'before', can: 'no' },
    title: 'הלכה כר׳ יהודה בן תימא',
    short: 'הלכה כרבי יהודה בן תימא',
    mark: 'אמר רב נחמן אמר רב הלכה כרבי יהודה בן תימא',
    gloss: 'ההלכה: תנאי שאי אפשר לקיים בטל, והמעשה קיים.',
    rashi: [],
    tosafot: [],
  },
  {
    line: 14,
    lane: 'c',
    kind: 'דיוק',
    who: 'רב נחמן בר יצחק',
    title: 'וכך משמע במשנה',
    short: 'מתני׳ נמי דיקא',
    mark: "אמר רב נחמן בר יצחק מתני' נמי דיקא דקתני כל שאפשר לו לקיימו בסופו והתנה עליו מתחילתו תנאו קיים הא אי אפשר לו לקיימו תנאו בטל שמע מינה",
    gloss:
      'גם המשנה מדויקת כך: ״כל שאפשר לו לקיימו… תנאו קיים״, ומשמע שאם אי אפשר, תנאו בטל. רש״י: המשנה הסתמית היא כר׳ יהודה בן תימא. תוספות שואלים מה רב נחמן בר יצחק מוסיף על רב, ולמה ״דיקא״ על דבר שכתוב במפורש; ומתרצים שבלי המילה ״כל״ אפשר היה לקרוא את הסיפא כהמשך הרישא, ורק ממנה מדייקים שזה כלל בפני עצמו.',
    rashi: ['14:1'],
    tosafot: ['14:1'],
  },
]

/* The machine: a condition runs through three gates, one per question the sugya asks of it. */

interface Kind {
  name: string
  sub: string
  /** the example, in the words of the daf or of Rashi */
  ex: string
}
const KINDS: Record<string, Kind> = {
  plain: {
    name: 'תנאי רגיל',
    sub: 'לא נגד מה שכתוב בתורה',
    ex: '״הרי זה גיטך על מנת ש…״',
  },
  shomer: {
    name: 'שומר שפוטר את עצמו',
    sub: 'המשנה',
    ex: 'שומר חנם: ״על מנת שאהיה פטור משבועה״',
  },
  mamon: {
    name: 'שאר וכסות',
    sub: 'נגד התורה, בדבר שבממון',
    ex: '״הרי את מקודשת לי על מנת שאין ליך עלי שאר וכסות״',
  },
  other: {
    name: 'עונה',
    sub: 'נגד התורה, בדבר שאינו ממון',
    ex: '״הרי את מקודשת לי על מנת שאין ליך עלי עונה״',
  },
}
const OPS: Record<string, { who: string; sub: string }> = {
  meir: { who: 'ר׳ מאיר', sub: 'כולה ר״מ · המסקנא' },
  yehuda: { who: 'ר׳ יהודה', sub: 'בדבר שבממון תנאו קיים' },
}
const IMPS: Record<string, { who: string; sub: string }> = {
  ybt: { who: 'ר׳ יהודה בן תימא', sub: 'כמפליגה · הלכה' },
  rabanan: { who: 'חכמים', sub: 'גם זה תנאי' },
}

const op = (s: FigureState): string => (s.op === 'yehuda' ? 'yehuda' : 'meir')
const imp = (s: FigureState): string => (s.imp === 'rabanan' ? 'rabanan' : 'ybt')
const kindOf = (s: FigureState): string =>
  typeof s.kind === 'string' && s.kind in KINDS ? s.kind : 'shomer'
const after = (s: FigureState): boolean => s.order === 'after'
const impossible = (s: FigureState): boolean => s.can === 'no'

interface Gate {
  name: string
  ask: string
  pass: boolean
  value: string
  src: string
  /** the step that says it */
  step: number
}

/** The three gates, in order, as the condition meets them. */
function gates(s: FigureState): Gate[] {
  const o = op(s)
  const k = kindOf(s)
  const g1: Gate =
    k === 'plain'
      ? {
          name: 'נגד התורה',
          ask: 'מתנה על מה שכתוב בתורה?',
          pass: true,
          value: 'לא: אין כאן דבר שהתורה חייבה',
          src: 'שורה 3',
          step: 1,
        }
      : k === 'shomer'
        ? o === 'meir'
          ? {
              name: 'נגד התורה',
              ask: 'מתנה על מה שכתוב בתורה?',
              pass: true,
              value: 'לא: מעולם לא קיבל עליו דין שומר',
              src: 'שורה 8 · רש״י',
              step: 8,
            }
          : {
              name: 'נגד התורה',
              ask: 'מתנה על מה שכתוב בתורה?',
              pass: true,
              value: 'כן, אבל בדבר שבממון: תנאו קיים',
              src: 'שורה 5',
              step: 3,
            }
        : k === 'mamon'
          ? o === 'meir'
            ? {
                name: 'נגד התורה',
                ask: 'מתנה על מה שכתוב בתורה?',
                pass: false,
                value: 'כן: מקודשת, ותנאו בטל',
                src: 'שורה 5',
                step: 4,
              }
            : {
                name: 'נגד התורה',
                ask: 'מתנה על מה שכתוב בתורה?',
                pass: true,
                value: 'כן, אבל בדבר שבממון: תנאו קיים',
                src: 'שורה 5 · רש״י: שאר וכסות',
                step: 3,
              }
          : {
              name: 'נגד התורה',
              ask: 'מתנה על מה שכתוב בתורה?',
              pass: false,
              value:
                o === 'meir'
                  ? 'כן: מקודשת, ותנאו בטל'
                  : 'כן, ובדבר שאינו ממון: גם ר׳ יהודה מודה שבטל',
              src: o === 'meir' ? 'שורה 5' : 'שורה 6 · רש״י: רק שאר וכסות הם ממון',
              step: o === 'meir' ? 4 : 6,
            }
  const g2: Gate = !after(s)
    ? {
        name: 'הסדר',
        ask: 'המעשה נאמר לפני התנאי?',
        pass: true,
        value: 'לא: התנאי קודם למעשה',
        src: 'שורה 3',
        step: 1,
      }
    : o === 'meir'
      ? {
          name: 'הסדר',
          ask: 'המעשה נאמר לפני התנאי?',
          pass: false,
          value: 'כן: מעשה קודם לתנאי, אינו תנאי',
          src: 'שורה 7 · אבא חלפתא בשם ר״מ',
          step: 7,
        }
      : {
          name: 'הסדר',
          ask: 'המעשה נאמר לפני התנאי?',
          pass: true,
          value: 'כן, ולר׳ יהודה זה לא מבטל',
          src: 'משתמע משורה 7 · תוספות',
          step: 7,
        }
  const g3: Gate = !impossible(s)
    ? {
        name: 'אפשר לקיים',
        ask: 'אי אפשר לקיים את התנאי?',
        pass: true,
        value: 'לא: אפשר לקיימו בסופו',
        src: 'שורה 3',
        step: 1,
      }
    : imp(s) === 'ybt'
      ? {
          name: 'אפשר לקיים',
          ask: 'אי אפשר לקיים את התנאי?',
          pass: false,
          value: 'כן: אינו אלא כמפליגה',
          src: 'שורה 13 · הלכה, שורה 14',
          step: 13,
        }
      : {
          name: 'אפשר לקיים',
          ask: 'אי אפשר לקיים את התנאי?',
          pass: true,
          value: 'כן, ולחכמים בכל זאת תנאו קיים',
          src: 'שורות 11–12',
          step: 12,
        }
  return [g1, g2, g3]
}

/** The index of the gate that stops the condition, or -1 if it passes all three. */
const stopAt = (gs: Gate[]): number => gs.findIndex((g) => !g.pass)

function readout(s: FigureState): Readout {
  const gs = gates(s)
  const at = stopAt(gs)
  const k = KINDS[kindOf(s)]!
  const holds = at < 0
  // the step that decides: the gate that stopped it, or the last gate that said something
  const deciding = holds ? (impossible(s) ? gs[2]! : after(s) ? gs[1]! : gs[0]!) : gs[at]!
  const st = steps[deciding.step]!
  const rows: ReadoutRow[] = gs.map((g, i) =>
    at >= 0 && i > at
      ? { label: `שער ${i + 1} · ${g.name}`, value: 'התנאי לא הגיע לכאן', muted: true }
      : { label: `שער ${i + 1} · ${g.name}`, value: g.value, src: g.src },
  )
  rows.push({
    label: 'התנאי',
    value:
      (impossible(s) && kindOf(s) === 'plain' ? '״הרי זה גיטך על מנת שתעלי לרקיע״' : k.ex) +
      (after(s) ? ' · המעשה נאמר קודם, כמו ״הרי מעשה זה שלך אם תעשה…״ (רש״י)' : ''),
  })
  return {
    outcome: holds ? 'a' : 'b',
    headLabel: 'התנאי',
    head: holds ? 'קיים: המעשה תלוי בו' : 'בטל, והמעשה קיים בלעדיו',
    headSrc: deciding.src,
    rows,
    quote: `״${st.short}״`,
    cite: `${st.who} · בבא מציעא צד ע״א, שורה ${st.line}`,
  }
}

const GY = [5, 9, 13]
const TZ = 1.55

/** A rolled scroll lying on its side: the condition. */
function scroll(x: number, y: number, m: Mats, k = 1): string {
  const t = tones(m.milk)
  const b = tones(m.wood)
  const w = 9 * k
  const h = 5.2 * k
  return (
    `<rect x="${r1(x - w)}" y="${r1(y - h)}" width="${r1(w * 2)}" height="${r1(h * 2)}" rx="${r1(h * 0.5)}" fill="${m.milk}" stroke="${t.edge}" stroke-width=".7"/>` +
    `<line x1="${r1(x - w * 0.55)}" y1="${r1(y - h * 0.15)}" x2="${r1(x + w * 0.55)}" y2="${r1(y - h * 0.15)}" stroke="${t.edge}" stroke-width=".5" opacity=".6"/>` +
    `<line x1="${r1(x - w * 0.55)}" y1="${r1(y + h * 0.35)}" x2="${r1(x + w * 0.3)}" y2="${r1(y + h * 0.35)}" stroke="${t.edge}" stroke-width=".5" opacity=".6"/>` +
    `<rect x="${r1(x - w - 1.6 * k)}" y="${r1(y - h - 1.2 * k)}" width="${r1(3.2 * k)}" height="${r1(h * 2 + 2.4 * k)}" rx="1.4" fill="${m.wood}" stroke="${b.edge}" stroke-width=".6"/>` +
    `<rect x="${r1(x + w - 1.6 * k)}" y="${r1(y - h - 1.2 * k)}" width="${r1(3.2 * k)}" height="${r1(h * 2 + 2.4 * k)}" rx="1.4" fill="${m.wood}" stroke="${b.edge}" stroke-width=".6"/>`
  )
}

function route(at: number): Vec3[] {
  const a: Vec3[] = [
    [3, 1.3, 2.05],
    [3, 2.6, TZ],
  ]
  if (at >= 0) {
    const gy = GY[at]!
    a.push([3, gy - 0.2, TZ], [3, gy + 0.5, TZ], [7.4, gy + 2.1, TZ], [7.4, 16.3, TZ])
    a.push([7.4, 17.4, 2.9], [7.4, 18.8, 2.3])
  } else a.push([3, 16.3, TZ], [3, 17.4, 2.9], [3, 18.8, 2.3])
  return a
}

const figure: Figure = {
  title: 'מכונת התנאים',
  hint: 'בחרו שיטה ותנאי, והריצו אותו דרך שלושת השערים של הסוגיה',
  controls: [
    {
      kind: 'choice',
      id: 'op',
      label: 'שיטה בתנאי נגד התורה ובסדר',
      options: Object.entries(OPS).map(([value, o]) => ({ value, label: o.who, sub: o.sub })),
    },
    {
      kind: 'choice',
      id: 'kind',
      label: 'על מה התנאי',
      options: Object.entries(KINDS).map(([value, k]) => ({ value, label: k.name, sub: k.sub })),
    },
    {
      kind: 'choice',
      id: 'order',
      label: 'מה נאמר קודם',
      options: [
        { value: 'before', label: 'התנאי', sub: 'אם תעשה, הרי זה שלך' },
        { value: 'after', label: 'המעשה', sub: 'הרי זה שלך, אם תעשה' },
      ],
    },
    {
      kind: 'choice',
      id: 'can',
      label: 'אפשר לקיים את התנאי?',
      options: [
        { value: 'yes', label: 'אפשר', sub: 'כמו רוב התנאים' },
        { value: 'no', label: 'אי אפשר', sub: 'על מנת שתעלי לרקיע' },
      ],
    },
    {
      kind: 'choice',
      id: 'imp',
      label: 'שיטה בתנאי שאי אפשר לקיים',
      options: Object.entries(IMPS).map(([value, o]) => ({ value, label: o.who, sub: o.sub })),
    },
  ],
  initial: { op: 'meir', kind: 'shomer', order: 'before', can: 'yes', imp: 'ybt' },
  station: () => 'gates',
  readout,
  token: (_s, m, x, y) => scroll(x, y - 3, m),
  scene({ state: s, mats: m, collected }) {
    const gs = gates(s)
    const at = stopAt(gs)
    const holds = at < 0
    const d: string[] = []
    d.push(
      poly(
        [P(-0.4, -0.2, 0), P(10.6, -0.2, 0), P(10.8, 22.6, 0), P(-0.2, 22.6, 0)].map((p): Pt => [
          p[0] + 6,
          p[1] + 8,
        ]),
        '#000',
        'none',
        'opacity=".10"',
      ),
    )
    d.push(box(0, 0, 0, 10, 22, 0.7, m.base))
    const bt = tones(m.base)
    for (const [x, y] of [
      [0.5, 0.5],
      [9.5, 0.5],
      [0.5, 21.5],
      [9.5, 21.5],
      [0.5, 11],
      [9.5, 11],
    ] as const)
      d.push(dot(P(x, y, 0.7), 2, bt.dark, bt.edge))
    d.push(sideText(P(10, 11, 0.16), 'BAVA METZIA 94a · 2–14', 8.5, bt.hi))
    // the table the conditions come from
    d.push(box(1.9, 0.5, 0.7, 2.2, 1.6, 1.1, m.wood))
    const sp = P(2.55, 0.85, 1.8)
    d.push(scroll(sp[0], sp[1] - 3, m, 0.8))
    // the main track, and the track for conditions that are void
    d.push(box(2.4, 2.2, 0.7, 1.2, 14.2, 0.45, m.steel))
    d.push(box(6.8, 6.6, 0.7, 1.2, 9.8, 0.45, m.steel))
    const ft = tones(m.steel)
    for (let y = 3; y < 16.4; y += 1.2) d.push(seg(P(2.4, y, 1.15), P(3.6, y, 1.15), ft.edge, 0.5))
    for (let y = 7.2; y < 16.4; y += 1.2) d.push(seg(P(6.8, y, 1.15), P(8, y, 1.15), ft.edge, 0.5))
    // the gates
    GY.forEach((gy, i) => {
      const state = at >= 0 && i > at ? 'idle' : !gs[i]!.pass ? 'stop' : 'open'
      let g = `<g opacity="${state === 'idle' ? 0.45 : 1}">`
      g += box(1.7, gy, 0.7, 0.35, 0.35, 3.5, m.brass)
      const bar = state === 'stop' ? 1.25 : 3.25
      g += box(2.05, gy + 0.03, bar, 1.95, 0.28, 0.32, state === 'stop' ? m.b : m.steel)
      g += box(4.0, gy, 0.7, 0.35, 0.35, 3.5, m.brass)
      g += box(1.7, gy, 4.2, 2.65, 0.35, 0.45, m.brass)
      g += `</g>`
      d.push(g)
      if (state === 'stop') d.push(trough(2.4, 3.6, gy + 0.45, 1.3, 4.4, gy + 2.05, 1.2, m.steel))
    })
    // the two bins
    const bin = (x: number, kind: 'a' | 'b') => {
      let out = box(x, 16.8, 0.7, 4, 4, 2.0, m.steel, { open: 0.22 })
      const R = rnd(kind === 'a' ? 5 : 13)
      for (let i = 0; i < Math.min(collected[kind], 8); i++) {
        const c = P(x + 0.9 + R() * 2.2, 16.8 + 0.9 + R() * 2.2, 2.45)
        out += scroll(c[0], c[1], m, 0.7)
      }
      if ((kind === 'a') === holds)
        out += poly(
          [P(x, 16.8, 2.7), P(x + 4, 16.8, 2.7), P(x + 4, 20.8, 2.7), P(x, 20.8, 2.7)],
          'none',
          kind === 'a' ? m.a : m.b,
          'stroke-width="2.4"',
        )
      return out
    }
    d.push(bin(1.0, 'a'), bin(5.4, 'b'))

    const L: string[] = []
    GY.forEach((gy, i) => {
      const g = gs[i]!
      const an = P(1.7, gy, 4.65)
      const verdict = at >= 0 && i > at ? 'לא הגיע' : g.pass ? 'עובר' : 'נעצר: התנאי בטל'
      L.push(callout(an, an[0] - 78, an[1] - 22, `${i + 1}. ${g.ask}`, verdict))
    })
    const src = P(4.1, 0.5, 1.8)
    L.push(callout(src, src[0] + 40, src[1] - 40, KINDS[kindOf(s)]!.name, 'התנאי'))
    const ba = P(1.0, 16.8, 2.7)
    const bb = P(9.4, 20.8, 0.7)
    L.push(
      leader(ba, [ba[0] - 26, ba[1] - 30]) +
        tag(ba[0] - 40, ba[1] - 42, 'התנאי קיים', holds ? 'a' : 'off'),
    )
    L.push(
      leader(bb, [bb[0] + 30, bb[1] + 22]) +
        tag(bb[0] + 70, bb[1] + 34, 'התנאי בטל, המעשה קיים', holds ? 'off' : 'b'),
    )
    const r = readout(s)
    return {
      defs: grad('an-g-steel', m.steel),
      scene: d.join(''),
      labels: L.join(''),
      route: route(at),
      aria: `${KINDS[kindOf(s)]!.name}, לפי ${OPS[op(s)]!.who}${impossible(s) ? ` ו${IMPS[imp(s)]!.who}` : ''}: ${holds ? 'התנאי עובר את שלושת השערים, והוא קיים' : `התנאי נעצר בשער ${at + 1}, והוא בטל`}. ${r.headSrc}.`,
    }
  },
}

export const bavaMetzia94a: Anatomy = {
  ref: 'Bava Metzia 94a',
  title: 'מתי תנאי מחזיק',
  lede: 'המשנה: שומר יכול להתנות שיהיה פטור ממה שהתורה מחייבת אותו, ובכל זאת ״כל המתנה על מה שכתוב בתורה תנאו בטל״. הגמרא מחפשת של מי המשנה: ר׳ יהודה, שמתיר בדבר שבממון, או ר׳ מאיר; ומסיקה שכולה ר׳ מאיר, כי השומר מעולם לא קיבל עליו את דין התורה. ובסוף: תנאי שאי אפשר לקיים, כמו ״על מנת שתעלי לרקיע״, לר׳ יהודה בן תימא אינו אלא דיבור, והלכה כמותו.',
  laneA: 'מי שנה את המשנה, ומה מחזיק את התנאי',
  laneB: 'הקושיות והשיטה החולקת',
  steps,
  focus: 1,
  caveats: [
    'הדף לא אומר מה דעת ר׳ יהודה בתנאי שהמעשה נאמר לפניו. המכונה הולכת לפי מה שמשתמע מהקושיא ״מאן שמעת ליה… ר״מ״, וכך כתבו תוספות (שורה 7), אף שרש״י בגיטין עה ע״א פירש שגם חכמים מודים לר׳ מאיר בזה.',
    'המחלוקת בתנאי שאי אפשר לקיים מורצת בנפרד ממחלוקת ר׳ מאיר ור׳ יהודה. המכונה לא מריצה את שורות 9–10, שומר שכר שמחמיר על עצמו להיות כשואל.',
  ],
  parts: [
    {
      lines: [1],
      name: 'הוליכן למקום גדודי חיה',
      sub: 'סוף הסוגיה מעמוד צג ע״ב',
      text: 'רועה שהתרברב בפני גנב: ״כך וכך אנשים, כך וכך כלבים וכך וכך קלעים יש איתנו״, והגנב בא ולקח. הדין: כאילו הוליך את הבהמות למקום של חיות רעות ולסטים. רש״י: הוא הזכיר לגנב איפה הבהמות, וגרם לו לבוא בכך שהתגרה בו.',
    },
    {
      lines: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
      name: 'מתנה על מה שכתוב בתורה',
      sub: 'המכונה והמהלך',
      text: 'שומר מתנה להיות פטור, ולכאורה זה תנאי נגד התורה. הגמרא מעמידה את המשנה כר׳ יהודה, נדחית מן הסיפא, ומסיקה שכולה ר׳ מאיר: השומר לא קיבל עליו מעולם את דין התורה. שומר שכר יכול גם להחמיר להיות כשואל: לשמואל בקניין, לר׳ יוחנן גם בדיבור. ובסוף: תנאי שאי אפשר לקיימו, לחכמים קיים, ולר׳ יהודה בן תימא בטל, והלכה כמותו.',
    },
    {
      lines: [15, 16],
      name: 'השואל את הפרה',
      sub: 'פרק שמיני · ממשיך בעמוד ב׳',
      text: 'סוף פרק השוכר את הפועלים ותחילת פרק השואל את הפרה. המשנה: השואל פרה ושאל או שכר את בעליה עמה, ומתה, פטור, שנאמר ״אם בעליו עמו לא ישלם״.',
    },
  ],
  figure,
}
