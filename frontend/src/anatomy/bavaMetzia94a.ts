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
    set: { op: 'meir', ex: 'chinam', order: 'before' },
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
    set: { op: 'meir', ex: 'gad', order: 'before' },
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
    set: { op: 'yehuda', ex: 'chinam', order: 'before' },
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
    set: { op: 'meir', ex: 'shear', order: 'before' },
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
    set: { op: 'yehuda', ex: 'onah', order: 'before' },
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
    set: { op: 'meir', ex: 'chinam', order: 'after' },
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
    set: { op: 'meir', ex: 'chinam', order: 'before' },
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
    set: { kop: 'shmuel', ex: 'sachar', kinyan: 'no', order: 'before' },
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
    set: { kop: 'yochanan', ex: 'sachar', kinyan: 'no', order: 'before' },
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
    set: { imp: 'ybt', ex: 'rakia', order: 'before' },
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
    set: { imp: 'rabanan', ex: 'rakia', order: 'before' },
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
    set: { imp: 'ybt', ex: 'rakia', order: 'before' },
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
    set: { imp: 'ybt', ex: 'rakia', order: 'before' },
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

/* The machine: a condition runs through four gates, one per question the sugya asks of it. */

interface Example {
  name: string
  sub: string
  /** what the condition does to what the Torah says */
  against: 'no' | 'shomer' | 'mamon' | 'other'
  /** it adds an obligation the Torah does not put on him */
  adds?: boolean
  impossible?: boolean
  /** the bailee, and what his condition does to his liability */
  shomer?: ShomerId
  cond?: 'ptor' | 'shoel'
  /** the words, from the daf or from Rashi */
  ex: string
  src: string
}
type ShomerId = 'chinam' | 'sachar' | 'socher' | 'shoel'
type EventId = 'pshia' | 'geneiva' | 'ones' | 'melacha' | 'baalim'
const EVENTS: Record<EventId, { name: string; sub: string }> = {
  pshia: { name: 'פשיעה', sub: 'רשלנות בשמירה' },
  geneiva: { name: 'גניבה ואבידה', sub: '' },
  ones: { name: 'אונס', sub: 'שבורה, שבויה, מתה' },
  melacha: { name: 'מתה מחמת מלאכה', sub: 'מוות משימוש רגיל' },
  baalim: { name: 'בעליו עמו', sub: 'הבעלים עבדו אצלו' },
}
const SHOMER_NAME: Record<ShomerId, string> = {
  chinam: 'שומר חנם',
  sachar: 'שומר שכר',
  socher: 'שוכר',
  shoel: 'שואל',
}
/** What each bailee owes by the Torah, as in the table of the four bailees. */
const LAW: Record<ShomerId, Record<EventId, string>> = {
  chinam: {
    pshia: 'חייב',
    geneiva: 'פטור, בשבועה',
    ones: 'פטור, בשבועה',
    melacha: 'חייב: שליחות יד, אסור לו להשתמש',
    baalim: 'פטור',
  },
  sachar: {
    pshia: 'חייב',
    geneiva: 'חייב',
    ones: 'פטור, בשבועה',
    melacha: 'חייב: שליחות יד, אסור לו להשתמש',
    baalim: 'פטור',
  },
  socher: {
    pshia: 'חייב',
    geneiva: 'חייב',
    ones: 'פטור, בשבועה',
    melacha: 'פטור',
    baalim: 'פטור',
  },
  shoel: { pshia: 'חייב', geneiva: 'חייב', ones: 'חייב', melacha: 'פטור', baalim: 'פטור' },
}
const lawSrc = (e: EventId): string =>
  e === 'geneiva' || e === 'ones'
    ? 'משנה צג ע״א'
    : e === 'baalim'
      ? 'שמות כב, יד'
      : 'טבלת ארבעה שומרים'

/** What he owes once the condition holds, or undefined if the daf does not say. */
function withCondition(sh: ShomerId, cond: 'ptor' | 'shoel', e: EventId): string | undefined {
  const law = LAW[sh][e]
  if (e === 'baalim') return law
  if (cond === 'shoel') return e === 'ones' ? 'חייב, כשואל' : law
  if (e === 'melacha') return law
  if (e === 'pshia') return undefined
  if (sh === 'chinam') return 'פטור, בלי שבועה'
  if (sh === 'shoel') return 'פטור'
  return e === 'ones' ? 'פטור, בלי שבועה' : 'פטור'
}

/** Every example the amud gives, in the order it gives them. */
const EXAMPLES: Record<string, Example> = {
  chinam: {
    shomer: 'chinam',
    cond: 'ptor',
    name: 'שומר חנם',
    sub: 'פטור משבועה · שורה 2',
    against: 'shomer',
    ex: 'שומר חנם: ״על מנת שאהיה פטור משבועה״',
    src: 'שורה 2',
  },
  shoel: {
    shomer: 'shoel',
    cond: 'ptor',
    name: 'שואל',
    sub: 'פטור מלשלם · שורה 2',
    against: 'shomer',
    ex: 'שואל: ״על מנת שאהיה פטור מלשלם״',
    src: 'שורה 2',
  },
  nosei: {
    shomer: 'sachar',
    cond: 'ptor',
    name: 'נושא שכר',
    sub: 'פטור משבועה ומלשלם · שורה 2',
    against: 'shomer',
    ex: 'נושא שכר: ״על מנת שאהיה פטור משבועה ומלשלם״',
    src: 'שורה 2',
  },
  socher: {
    shomer: 'socher',
    cond: 'ptor',
    name: 'שוכר',
    sub: 'פטור משבועה ומלשלם · שורה 2',
    against: 'shomer',
    ex: 'שוכר: ״על מנת שאהיה פטור משבועה ומלשלם״',
    src: 'שורה 2',
  },
  gad: {
    name: 'בני גד ובני ראובן',
    sub: 'תנאי רגיל · רש״י, שורה 3',
    against: 'no',
    ex: '״אם יעברו… ונתתם להם״ (רש״י)',
    src: 'רש״י, שורה 3',
  },
  shear: {
    name: 'שאר',
    sub: 'מזונות · שורה 5',
    against: 'mamon',
    ex: '״הרי את מקודשת לי על מנת שאין ליך עלי שאר״',
    src: 'שורה 5',
  },
  kesut: {
    name: 'כסות',
    sub: 'בגדים · שורה 5',
    against: 'mamon',
    ex: '״הרי את מקודשת לי על מנת שאין ליך עלי כסות״',
    src: 'שורה 5',
  },
  onah: {
    name: 'עונה',
    sub: 'אינו ממון · שורה 5',
    against: 'other',
    ex: '״הרי את מקודשת לי על מנת שאין ליך עלי עונה״',
    src: 'שורה 5',
  },
  sachar: {
    shomer: 'sachar',
    cond: 'shoel',
    name: 'שומר שכר כשואל',
    sub: 'מחמיר על עצמו · שורה 9',
    against: 'no',
    adds: true,
    ex: 'שומר שכר: ״על מנת שאהיה חייב כשואל, גם באונסים״',
    src: 'שורה 9',
  },
  rakia: {
    name: 'שתעלי לרקיע',
    sub: 'גט · שורה 12',
    against: 'no',
    impossible: true,
    ex: '״הרי זה גיטך על מנת שתעלי לרקיע״',
    src: 'שורה 12',
  },
  tehom: {
    name: 'שתרדי לתהום',
    sub: 'גט · שורה 12',
    against: 'no',
    impossible: true,
    ex: '״הרי זה גיטך על מנת שתרדי לתהום״',
    src: 'שורה 12',
  },
  kaneh: {
    name: 'שתבלעי קנה של מאה אמה',
    sub: 'גט · שורה 12',
    against: 'no',
    impossible: true,
    ex: '״הרי זה גיטך על מנת שתבלעי קנה של מאה אמה״',
    src: 'שורה 12',
  },
  yam: {
    name: 'שתעברי את הים ברגליך',
    sub: 'גט · שורה 12',
    against: 'no',
    impossible: true,
    ex: '״הרי זה גיטך על מנת שתעברי את הים הגדול ברגליך״',
    src: 'שורה 12',
  },
}
const OPS: Record<string, { who: string; sub: string }> = {
  meir: { who: 'ר׳ מאיר', sub: 'כולה ר״מ · המסקנא' },
  yehuda: { who: 'ר׳ יהודה', sub: 'בדבר שבממון תנאו קיים' },
}
const KOPS: Record<string, { who: string; sub: string }> = {
  shmuel: { who: 'שמואל', sub: 'רק בקניין' },
  yochanan: { who: 'ר׳ יוחנן', sub: 'גם בדברים' },
}
const IMPS: Record<string, { who: string; sub: string }> = {
  ybt: { who: 'ר׳ יהודה בן תימא', sub: 'כמפליגה · הלכה' },
  rabanan: { who: 'חכמים', sub: 'גם זה תנאי' },
}

const op = (s: FigureState): string => (s.op === 'yehuda' ? 'yehuda' : 'meir')
const kop = (s: FigureState): string => (s.kop === 'yochanan' ? 'yochanan' : 'shmuel')
const imp = (s: FigureState): string => (s.imp === 'rabanan' ? 'rabanan' : 'ybt')
const exId = (s: FigureState): string =>
  typeof s.ex === 'string' && s.ex in EXAMPLES ? s.ex : 'chinam'
const exOf = (s: FigureState): Example => EXAMPLES[exId(s)]!
const evOf = (s: FigureState): EventId =>
  typeof s.ev === 'string' && s.ev in EVENTS ? (s.ev as EventId) : 'ones'
const after = (s: FigureState): boolean => s.order === 'after'
const kinyan = (s: FigureState): boolean => s.kinyan !== 'no'

interface Gate {
  name: string
  ask: string
  pass: boolean
  value: string
  src: string
  /** the step that says it */
  step: number
}

/** The four gates, in order, as the condition meets them. */
function gates(s: FigureState): Gate[] {
  const o = op(s)
  const e = exOf(s)
  const torah = (pass: boolean, value: string, src: string, step: number): Gate => ({
    name: 'נגד התורה',
    ask: 'מתנה על מה שכתוב בתורה?',
    pass,
    value,
    src,
    step,
  })
  const g1: Gate =
    e.against === 'no'
      ? torah(
          true,
          e.adds ? 'לא: הוא מוסיף על עצמו, לא פוטר את עצמו' : 'לא: אין כאן דבר שהתורה חייבה',
          e.adds ? 'שורה 9' : 'שורה 3',
          e.adds ? 9 : 1,
        )
      : e.against === 'shomer'
        ? o === 'meir'
          ? torah(true, 'לא: מעולם לא קיבל עליו דין שומר', 'שורה 8 · רש״י', 8)
          : torah(true, 'כן, אבל בדבר שבממון: תנאו קיים', 'שורה 5', 3)
        : e.against === 'mamon'
          ? o === 'meir'
            ? torah(false, 'כן: מקודשת, ותנאו בטל', 'שורה 5', 4)
            : torah(true, 'כן, אבל בדבר שבממון: תנאו קיים', 'שורה 5 · רש״י: שאר וכסות', 3)
          : o === 'meir'
            ? torah(false, 'כן: מקודשת, ותנאו בטל', 'שורה 5', 4)
            : torah(
                false,
                'כן, ובדבר שאינו ממון: גם ר׳ יהודה מודה שבטל',
                'שורה 6 · רש״י: רק שאר וכסות הם ממון',
                6,
              )
  const words = (pass: boolean, value: string, src: string, step: number): Gate => ({
    name: 'קניין',
    ask: 'מתחייב בדברים בלבד?',
    pass,
    value,
    src,
    step,
  })
  const g2: Gate = !e.adds
    ? words(true, 'אין כאן חיוב חדש שצריך קניין', 'שורה 9', 1)
    : kinyan(s)
      ? words(true, 'לא: קנו מידו', 'שורה 9', 9)
      : kop(s) === 'shmuel'
        ? words(false, 'כן: ״בדברים?״ בתמיה, דיבור לא מחייב', 'שורה 9 · רש״י', 9)
        : words(true, 'כן, ובכל זאת: בשביל השם של אדם נאמן', 'שורה 10', 10)
  const order = (pass: boolean, value: string, src: string, step: number): Gate => ({
    name: 'הסדר',
    ask: 'המעשה נאמר לפני התנאי?',
    pass,
    value,
    src,
    step,
  })
  const g3: Gate = !after(s)
    ? order(true, 'לא: התנאי קודם למעשה', 'שורה 3', 1)
    : o === 'meir'
      ? order(false, 'כן: מעשה קודם לתנאי, אינו תנאי', 'שורה 7 · אבא חלפתא בשם ר״מ', 7)
      : order(true, 'כן, ולר׳ יהודה זה לא מבטל', 'משתמע משורה 7 · תוספות', 7)
  const can = (pass: boolean, value: string, src: string, step: number): Gate => ({
    name: 'אפשר לקיים',
    ask: 'אי אפשר לקיים את התנאי?',
    pass,
    value,
    src,
    step,
  })
  const g4: Gate = !e.impossible
    ? can(true, 'לא: אפשר לקיימו בסופו', 'שורה 3', 1)
    : imp(s) === 'ybt'
      ? can(false, 'כן: אינו אלא כמפליגה', 'שורה 13 · הלכה, שורה 14', 13)
      : can(true, 'כן, ולחכמים בכל זאת תנאו קיים', 'שורות 11–12', 12)
  return [g1, g2, g3, g4]
}

/** The index of the gate that stops the condition, or -1 if it passes them all. */
const stopAt = (gs: Gate[]): number => gs.findIndex((g) => !g.pass)

function readout(s: FigureState): Readout {
  const gs = gates(s)
  const at = stopAt(gs)
  const e = exOf(s)
  const holds = at < 0
  // the step that decides: the gate that stopped it, or the last gate that had something to say
  const deciding = holds
    ? e.impossible
      ? gs[3]!
      : after(s)
        ? gs[2]!
        : e.adds
          ? gs[1]!
          : gs[0]!
    : gs[at]!
  const st = steps[deciding.step]!
  const rows: ReadoutRow[] = gs.map((g, i) =>
    at >= 0 && i > at
      ? { label: `שער ${i + 1} · ${g.name}`, value: 'התנאי לא הגיע לכאן', muted: true }
      : { label: `שער ${i + 1} · ${g.name}`, value: g.value, src: g.src },
  )
  rows.push({
    label: 'הדוגמה',
    value: e.ex + (after(s) ? ' · המעשה נאמר קודם, כמו ״הרי מעשה זה שלך אם תעשה…״ (רש״י)' : ''),
    src: e.src,
  })
  if (e.shomer && e.cond) {
    const ev = evOf(s)
    const law = LAW[e.shomer][ev]
    const then = holds ? withCondition(e.shomer, e.cond, ev) : law
    rows.unshift(
      { label: 'מה קרה', value: `${SHOMER_NAME[e.shomer]} · ${EVENTS[ev].name}` },
      { label: 'לפי התורה', value: law, src: lawSrc(ev) },
      then === undefined
        ? { label: 'עם התנאי', value: 'הדף לא אומר אם התנאי פוטר גם מפשיעה', muted: true }
        : {
            label: 'עם התנאי',
            value: then,
            src: !holds
              ? 'התנאי בטל, ודין התורה במקומו'
              : ev === 'baalim'
                ? 'בעליו עמו פטור בכל מקרה'
                : then === law
                  ? 'התנאי לא נוגע למקרה הזה'
                  : e.src,
          },
    )
  }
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

const GY = [4.2, 7.4, 10.6, 13.8]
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
  hint: 'בחרו דוגמה מן הסוגיה ושיטה, והריצו את התנאי דרך ארבעת השערים',
  controls: [
    {
      kind: 'choice',
      id: 'op',
      label: 'שיטה בתנאי נגד התורה ובסדר',
      options: Object.entries(OPS).map(([value, o]) => ({ value, label: o.who, sub: o.sub })),
    },
    {
      kind: 'choice',
      id: 'ex',
      label: 'הדוגמה',
      options: Object.entries(EXAMPLES).map(([value, e]) => ({ value, label: e.name, sub: e.sub })),
    },
    {
      kind: 'choice',
      id: 'ev',
      label: 'מה קרה לפיקדון · לדוגמאות של שומרים',
      options: Object.entries(EVENTS).map(([value, e]) => ({ value, label: e.name, sub: e.sub })),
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
      id: 'kinyan',
      label: 'עשו קניין? · שומר שכר כשואל',
      options: [
        { value: 'yes', label: 'קנו מידו', sub: 'קניין' },
        { value: 'no', label: 'בדברים', sub: 'בלי קניין' },
      ],
    },
    {
      kind: 'choice',
      id: 'kop',
      label: 'שיטה בהתחייבות בדברים',
      options: Object.entries(KOPS).map(([value, o]) => ({ value, label: o.who, sub: o.sub })),
    },
    {
      kind: 'choice',
      id: 'imp',
      label: 'שיטה בתנאי שאי אפשר לקיים',
      options: Object.entries(IMPS).map(([value, o]) => ({ value, label: o.who, sub: o.sub })),
    },
  ],
  initial: {
    op: 'meir',
    ex: 'chinam',
    ev: 'ones',
    order: 'before',
    kinyan: 'yes',
    kop: 'shmuel',
    imp: 'ybt',
  },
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
    d.push(box(6.8, 5.8, 0.7, 1.2, 10.6, 0.45, m.steel))
    const ft = tones(m.steel)
    for (let y = 3; y < 16.4; y += 1.2) d.push(seg(P(2.4, y, 1.15), P(3.6, y, 1.15), ft.edge, 0.5))
    for (let y = 6.4; y < 16.4; y += 1.2) d.push(seg(P(6.8, y, 1.15), P(8, y, 1.15), ft.edge, 0.5))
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
    L.push(callout(src, src[0] + 40, src[1] - 40, exOf(s).name, 'הדוגמה'))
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
      aria: `${exOf(s).name}, לפי ${OPS[op(s)]!.who}${exOf(s).adds ? ` ו${KOPS[kop(s)]!.who}` : ''}${exOf(s).impossible ? ` ו${IMPS[imp(s)]!.who}` : ''}: ${holds ? 'התנאי עובר את ארבעת השערים, והוא קיים' : `התנאי נעצר בשער ${at + 1}, והוא בטל`}. ${r.headSrc}.`,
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
    'שלוש המחלוקות (ר׳ מאיר ור׳ יהודה; שמואל ור׳ יוחנן; חכמים ור׳ יהודה בן תימא) מורצות כל אחת בשער שלה, בלי תלות זו בזו. הדף לא אומר אם שומר שפוטר את עצמו צריך קניין; המכונה לא דורשת.',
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
