import {
  blend,
  box,
  callout,
  cyl,
  dot,
  ease,
  ell,
  floorText,
  grad,
  leader,
  lump,
  P,
  poly,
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
import type { Anatomy, Figure, FigureState, Readout, Step } from './types'

/* Berakhot 37b, lines 5-10: when are crumbs cooked in a pot (chavitza) still bread? */

const SIZES = [
  { v: 0.15, name: 'פירורים דקים' },
  { v: 0.25, name: 'רבע זית' },
  { v: 0.5, name: 'חצי זית' },
  { v: 0.75, name: 'שלושה רבעי זית' },
  { v: 1, name: 'כזית' },
  { v: 1.5, name: 'יותר מכזית' },
]

const steps: Step[] = [
  {
    line: 5,
    lane: 'a',
    kind: 'מימרא',
    who: 'רב יוסף',
    set: { op: 'yosef' },
    title: 'הגודל קובע',
    short: 'האי חביצא דאית ביה פרורין כזית… המוציא',
    mark: 'האי חביצא דאית ביה פרורין כזית בתחלה מברך עליו המוציא לחם מן הארץ ולבסוף מברך עליו שלש ברכות דלית ביה פרורין כזית בתחלה מברך עליו בורא מיני מזונות ולבסוף ברכה אחת מעין שלש',
    gloss:
      'בחביצא שיש בה פירורים בגודל כזית מברכים המוציא לפני וברכת המזון אחרי. אם אין בה פירורים בגודל כזית: בורא מיני מזונות לפני, וברכה אחת מעין שלש אחרי.',
    rashi: ['5:1'],
    tosafot: ['5:1'],
  },
  {
    line: 6,
    lane: 'a',
    kind: 'ראיה',
    who: 'רב יוסף',
    title: 'ראיה מן המנחות',
    short: 'נטלן לאכלן מברך המוציא… וכולן פותתן כזית',
    mark: 'נטלן לאכלן מברך המוציא לחם מן הארץ ותני עלה וכולן פותתן כזית',
    gloss:
      'הכהן שאוכל מנחות מברך המוציא, ואת המנחות פותתים לפתיתים בגודל כזית. משמע שפתיתים בגודל כזית עדיין לחם.',
    rashi: ['6:1', '6:5', '6:6', '6:7'],
    tosafot: [],
  },
  {
    line: 7,
    lane: 'b',
    kind: 'קושיא',
    who: 'אביי',
    title: 'ומה עם תנא דבי רבי ישמעאל?',
    short: 'פורכן עד שמחזירן לסלתן, ה״נ דלא בעי ברוכי המוציא?',
    mark: 'אלא מעתה לתנא דבי ר"י דאמר פורכן עד שמחזירן לסלתן ה"נ דלא בעי ברוכי המוציא לחם מן הארץ',
    gloss:
      'לפי תנא דבי רבי ישמעאל מפוררים את המנחות עד שהן חוזרות להיות סולת. אם הגודל קובע, על פירורים כאלה לא היו מברכים המוציא.',
    rashi: ['7:1', '7:2'],
    tosafot: [],
  },
  {
    line: 7,
    lane: 'b',
    kind: 'וכי תימא · ברייתא',
    who: 'אביי',
    title: 'אבל יוצאים בהם ידי מצה',
    short: 'לקט מכולן כזית… יוצא בו ידי חובתו בפסח',
    mark: 'וכי תימא ה"נ והתניא לקט מכולן כזית ואכלן אם חמץ הוא ענוש כרת ואם מצה הוא אדם יוצא בו ידי חובתו בפסח',
    gloss:
      'ואם תאמר שבאמת לא מברכים עליהם המוציא: ברייתא אומרת שמי שליקט מהם כזית יוצא בו ידי מצה בפסח. מצה חייבת להיות לחם, אז גם פירורים קטנים מכזית הם לחם.',
    rashi: ['7:3', '7:4'],
    tosafot: ['7:1'],
    tosafotNote: 'חולק על רש״י',
  },
  {
    line: 8,
    lane: 'a',
    kind: 'תירוץ',
    who: 'הגמרא',
    title: 'כשחזר ולש אותם',
    short: 'הכא במאי עסקינן בשערסן',
    mark: 'הכא במאי עסקינן בשערסן',
    gloss:
      'הברייתא מדברת כשחזר ולש את הפירורים יחד ואפה אותם. אז הם שוב לחם אחד, ואין מכאן ראיה על פירורים קטנים.',
    rashi: ['8:1'],
    tosafot: [],
  },
  {
    line: 8,
    lane: 'b',
    kind: 'דחייה',
    who: 'הגמרא',
    title: '״שאכלן״, לא ״שאכלו״',
    short: 'ואי בשערסן, ״שאכלו״ מיבעי ליה',
    mark: 'אי הכי אימא סיפא והוא שאכלן בכדי אכילת פרס ואי בשערסן האי שאכלן שאכלו מיבעי ליה',
    gloss:
      'סוף הברייתא אומר ״שאכלן״, בלשון רבים. אם הפירורים נלושו לגוש אחד, היה צריך לומר ״שאכלו״.',
    rashi: ['8:2', '8:3'],
    tosafot: [],
  },
  {
    line: 9,
    lane: 'a',
    kind: 'תירוץ',
    who: 'הגמרא',
    title: 'מכיכר גדולה',
    short: 'הכא במאי עסקינן בבא מלחם גדול',
    mark: 'הכא במאי עסקינן בבא מלחם גדול',
    gloss:
      'הפירורים באו מכיכר גדולה שחלק ממנה עוד שלם. לכן הם נחשבים לחם, ושוב אין מכאן ראיה על פירורים קטנים בעלמא.',
    rashi: ['9:1'],
    tosafot: [],
  },
  {
    line: 10,
    lane: 'c',
    kind: 'מסקנה · מאי הוה עלה',
    who: 'רב ששת',
    set: { op: 'sheshet' },
    title: 'גם בלי כזית, המוציא',
    short: 'אף על גב דלית ביה פרורין כזית, מברך עליו המוציא',
    mark: 'מאי הוה עלה אמר רב ששת האי חביצא אף על גב דלית ביה פרורין כזית מברך עליו המוציא לחם מן הארץ',
    gloss: 'ההכרעה: גם כשאין בחביצא פירורים בגודל כזית, מברכים עליה המוציא. הגודל כבר לא המבחן.',
    rashi: [],
    tosafot: [],
  },
  {
    line: 10,
    lane: 'c',
    kind: 'סייג · הלכה',
    who: 'רבא',
    set: { op: 'rava' },
    title: 'רק אם נראית כלחם',
    short: 'והוא דאיכא עליה תוריתא דנהמא',
    mark: 'אמר רבא והוא דאיכא עליה תוריתא דנהמא',
    gloss:
      'רבא מוסיף תנאי: רק אם עדיין יש עליה מראה של לחם. תוספות: כך ההלכה, כי רבא הוא האחרון, ולא צריך כזית. ומבחן המראה: שמים את הפירורים במים, ואם המים מלבינים, מראה הלחם הלך.',
    rashi: ['10:1'],
    tosafot: ['10:1', '10:2'],
  },
]

const OPS: Record<string, { step: number; station: string; label: string }> = {
  yosef: { step: 0, station: 'sieve', label: 'מסננת בגודל כזית' },
  sheshet: { step: 7, station: 'open', label: 'בלי מסננת' },
  rava: { step: 8, station: 'tank', label: 'אמבט מים: מבחן המראה' },
}
const op = (s: FigureState): string => (typeof s.op === 'string' && s.op in OPS ? s.op : 'yosef')
const sizeOf = (s: FigureState) => SIZES[Number(s.size) || 0] ?? SIZES[0]!
const soaked = (s: FigureState): boolean => s.soak === true

function readout(s: FigureState): Readout {
  const o = op(s)
  const size = sizeOf(s)
  const st = steps[OPS[o]!.step]!
  const quote = `״${st.short}״`
  const cite = `${st.who} · ברכות לז ע״ב, שורה ${st.line}`
  const crumbs = { label: 'הפירורים', value: size.name + (soaked(s) ? ', שרויים במים' : '') }
  if (o === 'yosef') {
    const bread = size.v >= 1
    return {
      outcome: bread ? 'a' : 'b',
      headLabel: 'ברכה ראשונה',
      head: bread ? 'המוציא לחם מן הארץ' : 'בורא מיני מזונות',
      headSrc: 'נאמר בשורה 5',
      rows: [
        {
          label: 'ברכה אחרונה',
          value: bread ? 'שלש ברכות (ברכת המזון)' : 'ברכה אחת מעין שלש',
          src: 'נאמר בשורה 5',
        },
        { label: 'המבחן', value: `האם יש בפירורים כזית? ${bread ? 'כן' : 'לא'}` },
        crumbs,
        {
          label: 'מראה לחם',
          value: soaked(s) ? 'אין: המים הלבינו' : 'יש',
          src: 'לא משנה לפי רב יוסף',
        },
      ],
      quote,
      cite,
    }
  }
  if (o === 'sheshet')
    return {
      outcome: 'a',
      headLabel: 'ברכה ראשונה',
      head: 'המוציא לחם מן הארץ',
      headSrc: 'נאמר בשורה 10',
      rows: [
        { label: 'ברכה אחרונה', value: '', src: 'הדף לא אומר', muted: true },
        { label: 'המבחן', value: 'אין מבחן: חביצא היא לחם' },
        crumbs,
        {
          label: 'מראה לחם',
          value: soaked(s) ? 'אין: המים הלבינו' : 'יש',
          src: 'לא משנה לפי רב ששת',
        },
      ],
      quote,
      cite,
    }
  const looks = !soaked(s)
  return {
    outcome: looks ? 'a' : 'b',
    headLabel: 'ברכה ראשונה',
    head: looks ? 'המוציא לחם מן הארץ' : 'בורא מיני מזונות',
    headSrc: looks ? 'נאמר בשורה 10' : 'משתמע משורה 10',
    rows: [
      looks
        ? { label: 'ברכה אחרונה', value: '', src: 'הדף לא אומר', muted: true }
        : { label: 'ברכה אחרונה', value: 'לא ברכת המזון', src: 'תוספות, בשם רבינו דוד ממי״ץ' },
      { label: 'המבחן', value: `האם יש עליה מראה של לחם? ${looks ? 'כן' : 'לא, המים הלבינו'}` },
      crumbs,
      { label: 'מראה לחם', value: looks ? 'יש' : 'אין: המים הלבינו' },
    ],
    quote,
    cite,
  }
}

const crumbR = (v: number) => 2.1 + 5.4 * v
const crumbColor = (s: FigureState, m: Mats) => (soaked(s) ? blend(m.crumb, m.milk, 0.55) : m.crumb)

function station(kind: string, dz: number, opacity: number, s: FigureState, m: Mats): string {
  let out = `<g opacity="${Math.round(opacity * 100) / 100}">`
  if (kind === 'sieve') {
    const z = 4.0 + dz
    const t = tones(m.brass)
    out += box(2.2, 9.8, z, 5.6, 3.2, 0.35, m.brass)
    const hole: Pt[] = []
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2
      hole.push(P(5 + 0.42 * Math.cos(a), 11.3 + 0.64 * Math.sin(a), z + 0.35))
    }
    out += poly(hole, t.inside, t.edge)
    out += floorText(P(5, 12.45, z + 0.35), 'כזית', 9, t.edge)
    for (const [bx, by] of [
      [2.55, 10.15],
      [7.45, 10.15],
      [2.55, 12.65],
      [7.45, 12.65],
    ] as const)
      out += dot(P(bx, by, z + 0.35), 1.6, t.dark, t.edge)
  } else if (kind === 'open') {
    const z = 4.0 + dz
    out +=
      box(2.2, 9.8, z, 5.6, 0.35, 0.35, m.brass) +
      box(2.2, 9.8, z, 0.35, 3.2, 0.35, m.brass) +
      box(7.45, 9.8, z, 0.35, 3.2, 0.35, m.brass) +
      box(2.2, 12.65, z, 5.6, 0.35, 0.35, m.brass)
  } else {
    const z = 1.1 + dz
    const gt = tones(m.glass)
    const water = soaked(s) ? m.milk : m.water
    out += box(3, 10.2, 0.7, 4, 2.4, 0.4, m.steel)
    out +=
      seg(P(2.5, 9.9, z), P(2.5, 9.9, z + 3.1), gt.edge, 0.7) +
      seg(P(2.5, 9.9, z + 3.1), P(7.5, 9.9, z + 3.1), gt.edge, 0.7) +
      seg(P(2.5, 9.9, z + 3.1), P(2.5, 12.9, z + 3.1), gt.edge, 0.7)
    out += box(2.6, 10.0, z, 4.8, 2.8, 2.55, water, { op: 0.92, nohi: true })
    out += poly(
      [P(2.5, 12.9, z), P(7.5, 12.9, z), P(7.5, 12.9, z + 3.1), P(2.5, 12.9, z + 3.1)],
      m.glass,
      gt.edge,
      'fill-opacity=".28"',
    )
    out += poly(
      [P(7.5, 9.9, z), P(7.5, 12.9, z), P(7.5, 12.9, z + 3.1), P(7.5, 9.9, z + 3.1)],
      m.glass,
      gt.edge,
      'fill-opacity=".38"',
    )
    out += seg(P(2.5, 12.9, z + 3.1), P(7.5, 12.9, z + 3.1), gt.hi, 1)
    out += seg(P(7.5, 9.9, z + 3.1), P(7.5, 12.9, z + 3.1), gt.hi, 1)
    for (let k = 1; k < 4; k++) {
      const zz = z + 0.5 + k * 0.5
      out += seg(P(7.5, 12.6, zz), P(7.5, 12.25, zz), gt.edge, 0.6)
    }
  }
  return out + '</g>'
}

function route(kind: string, bread: boolean): Vec3[] {
  const a: Vec3[] = [
    [5, 3.4, 5.25],
    [5, 5.2, 5.1],
    [5, 9.7, 4.6],
  ]
  if (kind === 'sieve') {
    if (bread) a.push([5, 10.6, 4.6], [5, 13.3, 4.55])
    else a.push([5, 11.3, 4.5], [5, 11.3, 3.5], [5, 13.3, 3.75])
  } else if (kind === 'open') a.push([5, 11.3, 4.0], [5, 13.3, 3.8])
  else a.push([5, 10.6, 4.4], [5, 11.3, 2.3], [5, 12.5, 3.9], [5, 13.3, 3.8])
  if (bread) a.push([4.3, 14.5, 3.55], [2.7, 17.0, 3.05], [2.6, 18.3, 2.3])
  else a.push([5.7, 14.5, 3.55], [7.3, 17.0, 3.05], [7.4, 18.3, 2.3])
  return a
}

const figure: Figure = {
  title: 'מכונת החביצא',
  hint: 'בחרו שיטה, שנו את גודל הפירורים, והשרו אותם במים',
  controls: [
    {
      kind: 'choice',
      id: 'op',
      label: 'שיטה',
      options: [
        { value: 'yosef', label: 'רב יוסף', sub: 'לפי הגודל' },
        { value: 'sheshet', label: 'רב ששת', sub: 'תמיד לחם' },
        { value: 'rava', label: 'רבא', sub: 'לפי המראה · הלכה' },
      ],
    },
    {
      kind: 'scale',
      id: 'size',
      label: 'גודל הפירורים',
      steps: SIZES.map((x) => x.name),
      ticks: ['פירורים דקים', 'כזית', 'יותר מכזית'],
    },
    {
      kind: 'toggle',
      id: 'soak',
      label: 'השרו את הפירורים במים עד שהמים הלבינו',
      sub: 'המבחן של תוספות, כמו שנהג רבינו דוד ממי״ץ',
    },
  ],
  initial: { op: 'yosef', size: 2, soak: false },
  station: (s) => OPS[op(s)]!.station,
  readout,
  token: (s, m, x, y) => lump(x, y, crumbR(sizeOf(s).v), crumbColor(s, m)),
  scene({ state: s, mats: m, swap, collected }) {
    const r = readout(s)
    const bread = r.outcome === 'a'
    const here = OPS[op(s)]!.station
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
    d.push(sideText(P(10, 11, 0.16), 'BERAKHOT 37b · 5–10', 8.5, bt.hi))
    // the pot on its stand, with the crumbs
    d.push(box(3.3, 1.3, 0.7, 3.4, 3.4, 1.6, m.iron))
    const potIn = soaked(s) ? blend(tones(m.iron).inside, m.milk, 0.45) : tones(m.iron).inside
    d.push(box(5 - 2.3 - 1.3, 2.75, 4.55, 1.35, 0.5, 0.3, m.iron))
    d.push(cyl(5, 3, 2.3, 5.3, 2.3, m.iron, 'an-g-iron', { inner: 0.86, innerFill: potIn }))
    const R = rnd(7)
    const cr = crumbR(sizeOf(s).v)
    const cc = crumbColor(s, m)
    const pile: [number, number][] = []
    for (let i = 0; i < 11; i++) {
      const a = R() * Math.PI * 2
      const q = Math.sqrt(R()) * 1.35
      pile.push([5 + q * Math.cos(a), 3 + q * Math.sin(a)])
    }
    pile.sort((u, v) => u[0] + u[1] - (v[0] + v[1]))
    for (const [x, y] of pile) {
      const c = P(x, y, 5.12)
      d.push(lump(c[0], c[1], cr * (0.8 + R() * 0.4), cc))
    }
    d.push(trough(4.25, 5.75, 5.1, 5.0, 0, 9.7, 4.5, m.steel))
    const post = (x: number, y: number) => box(x, y, 0.7, 0.45, 0.45, 6.6, m.steel)
    d.push(post(1.5, 9.2), post(1.5, 13.5), post(8.2, 9.2))
    if (swap) {
      const p = swap.p
      if (p < 0.5) d.push(station(swap.from, ease(p / 0.5) * 6, 1 - p / 0.5, s, m))
      else d.push(station(swap.to, (1 - ease((p - 0.5) / 0.5)) * 6, (p - 0.5) / 0.5, s, m))
    } else d.push(station(here, 0, 1, s, m))
    d.push(
      seg(
        P(5, 11.3, 7.3),
        here === 'tank' ? P(5, 11.3, 4.25) : P(5, 11.3, 4.35),
        tones(m.steel).edge,
        1,
        'stroke-dasharray="2.2 1.8"',
      ),
    )
    const fx = bread ? -0.95 : 0.95
    const ft = tones(m.brass)
    d.push(
      poly(
        [
          P(4.55, 13.6, 3.62),
          P(5.45, 13.6, 3.62),
          P(5.45 + fx, 14.9, 3.38),
          P(4.55 + fx, 14.9, 3.38),
        ],
        ft.top,
        ft.edge,
      ),
    )
    d.push(dot(P(5, 13.6, 3.62), 2.2, ft.dark, ft.edge))
    d.push(post(8.2, 13.5))
    d.push(
      box(1.5, 9.2, 7.3, 7.15, 0.45, 0.4, m.steel),
      box(1.5, 9.2, 7.3, 0.45, 4.75, 0.4, m.steel),
      box(8.2, 9.2, 7.3, 0.45, 4.75, 0.4, m.steel),
      box(1.5, 13.5, 7.3, 7.15, 0.45, 0.4, m.steel),
    )
    const bin = (x: number, kind: 'a' | 'b') => {
      let out = box(x, 16.4, 0.7, 4, 4, 2.0, m.steel, { open: 0.22 })
      const Rb = rnd(kind === 'a' ? 3 : 11)
      for (let i = 0; i < collected[kind]; i++) {
        const c = P(x + 0.8 + Rb() * 2.4, 16.4 + 0.8 + Rb() * 2.4, 2.45)
        out += lump(
          c[0],
          c[1],
          3.2 + Rb() * 1.6,
          kind === 'a' ? m.crumb : blend(m.crumb, m.milk, 0.35),
        )
      }
      if (r.outcome === kind)
        out += poly(
          [P(x, 16.4, 2.7), P(x + 4, 16.4, 2.7), P(x + 4, 20.4, 2.7), P(x, 20.4, 2.7)],
          'none',
          kind === 'a' ? m.a : m.b,
          'stroke-width="2.4"',
        )
      return out
    }
    d.push(bin(0.6, 'a'), bin(5.4, 'b'))
    d.push(trough(3.4, 4.8, 14.5, 3.5, -1.4, 17.1, 3.0, m.steel))
    d.push(trough(5.2, 6.6, 14.5, 3.5, 1.4, 17.1, 3.0, m.steel))

    const L: string[] = []
    const pot = ell(5, 3, 5.3, 2.3)
    L.push(
      callout(
        [pot.x + pot.rx, pot.y],
        pot.x + pot.rx + 46,
        pot.y - 46,
        'אלפס עם חביצא',
        sizeOf(s).name + (soaked(s) ? ' · הושרו במים' : ''),
      ),
    )
    const st = steps[OPS[op(s)]!.step]!
    const sp = P(1.72, 9.42, 7.7)
    L.push(callout(sp, sp[0] - 84, sp[1] - 30, OPS[op(s)]!.label, `${st.who} · שורה ${st.line}`))
    const bb = P(0.6, 16.4, 2.7)
    const gb = P(9.4, 20.4, 0.7)
    L.push(
      leader(bb, [bb[0] - 26, bb[1] - 36]) +
        tag(bb[0] - 30, bb[1] - 50, 'המוציא', bread ? 'a' : 'off'),
    )
    L.push(
      leader(gb, [gb[0] + 30, gb[1] + 22]) +
        tag(gb[0] + 60, gb[1] + 34, 'בורא מיני מזונות', bread ? 'off' : 'b'),
    )
    return {
      defs: grad('an-g-iron', m.iron) + grad('an-g-steel', m.steel),
      scene: d.join(''),
      labels: L.join(''),
      route: route(here, bread),
      aria: `לפי ${st.who}: ${sizeOf(s).name}${soaked(s) ? ', שרויים במים' : ''}. הפירור הולך לסל ${bread ? 'המוציא' : 'בורא מיני מזונות'}.`,
    }
  },
}

export const berakhot37b: Anatomy = {
  ref: 'Berakhot 37b',
  title: 'מתי פירורים הם עדיין לחם',
  lede: 'חביצא היא פירורי לחם שבושלו בקדרה. רב יוסף אומר שהגודל קובע: פירורים בגודל כזית הם לחם. הגמרא מקשה, מתרצת ודוחה, ובסוף ההלכה עוברת למבחן אחר: האם הם עדיין נראים כלחם.',
  laneA: 'הטענה: הגודל קובע',
  laneB: 'הקושיות',
  steps,
  focus: 2,
  parts: [
    {
      lines: [1, 2, 3],
      name: 'של מי הברייתא?',
      sub: 'סוף הסוגיה מעמוד א׳',
      text: 'ברייתא אומרת שאחרי אורז מברכים ברכה אחת מעין שלש. לפי רבן גמליאל זה מסתדר, אבל אז הרישא שלה, על לחם שהתפורר, לא מסתדרת. לפי חכמים הרישא מסתדרת, אבל חכמים אומרים שאחרי אורז אין ברכה כלל. התשובה: זו ברייתא של חכמים, ומתקנים בה את האורז ל״ולבסוף אינו מברך עליו ולא כלום״.',
    },
    {
      lines: [4],
      name: 'ריהטא',
      sub: 'רבא',
      text: 'רבא אמר: ריהטא, תבשיל של קמח ודבש, של הכפריים, שיש בה הרבה קמח, מברכים עליה בורא מיני מזונות. של בני מחוזא, שיש בה מעט קמח, שהכל, כי הדבש עיקר. ואחר כך חזר בו: בשתיהן מזונות, כי רב ושמואל אמרו שכל שיש בו מחמשת המינים מברכים עליו בורא מיני מזונות.',
    },
    {
      lines: [5, 6, 7, 8, 9, 10],
      name: 'חביצא',
      sub: 'המכונה והמהלך',
      text: 'מתי פירורים שבושלו בקדרה עדיין נחשבים לחם. רב יוסף אומר: לפי הגודל. אחרי קושיא, תירוץ, דחייה ותירוץ, רב ששת מכריע שגם בלי כזית מברכים המוציא, ורבא מסייג: רק אם נראית כלחם.',
    },
    {
      lines: [11, 12, 13],
      name: 'חלה',
      sub: 'ממשיך בדף לח ע״א',
      text: 'מאפים שלא נאפו בתנור כרגיל: טרוקנין, טריתא ולחם העשוי לכותח. האם חייבים בהם חלה? רבין אומר בשם רבי יוחנן שטרוקנין פטורים, ואביי מסביר מה הם. הדיון ממשיך בדף לח ע״א.',
    },
  ],
  figure,
}
