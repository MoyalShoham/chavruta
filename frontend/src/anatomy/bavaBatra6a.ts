import {
  box,
  callout,
  dot,
  floorText,
  leader,
  mix,
  P,
  poly,
  pts,
  r1,
  seg,
  sideText,
  tag,
  tones,
  type Pt,
} from './iso'
import type { Anatomy, Figure, FigureState, Readout, Step } from './types'

/* Bava Batra 6a, lines 7-9: leaning a wall on part of the raised wall (סמך לפלגא). */

const LENS = [
  { v: 0.25, name: 'רבע מהאורך' },
  { v: 0.5, name: 'חצי מהאורך' },
  { v: 0.75, name: 'שלושה רבעים מהאורך' },
  { v: 1, name: 'כל האורך' },
]
const HEIGHTS = [
  { v: 0.5, name: 'עד חצי התוספת' },
  { v: 1, name: 'עד ראש הכותל' },
]
interface Sign {
  name: string
  dim: 'len' | 'h' | null
  kind: 'stop' | 'go' | null
  rt: string
  rashi: string
}
const SIGNS: Record<string, Sign> = {
  none: { name: 'אין סימן', dim: null, kind: null, rt: '', rashi: '' },
  karna: {
    name: 'קרנא',
    dim: 'len',
    kind: 'stop',
    rt: 'קצה הכותל קופל לפינה: סימן שלא יאריך אותו.',
    rashi: 'לפי רש״י, קרנא ולופתא הם יחד בנין קטן שחובר בקרן זוית, ואינו עשוי להימשך.',
  },
  lufta: {
    name: 'לופתא',
    dim: 'h',
    kind: 'stop',
    rt: 'ראש הכותל נבנה צר: סימן שלא יגביה אותו.',
    rashi: 'לפי רש״י, קרנא ולופתא הם יחד בנין קטן שחובר בקרן זוית, ואינו עשוי להימשך.',
  },
  afriza: {
    name: 'אפריזא',
    dim: 'len',
    kind: 'go',
    rt: 'קצה הכותל משונן, אבן בולטת ואבן שוקעת: סימן שיאריך אותו.',
    rashi:
      'לפי רש״י, אפריזא היא עץ עבה לאורך כל הכותל להניח עליו ראשי קורות: סימן שיגביה, ולא שיאריך.',
  },
  kevata: {
    name: 'קבעתא דכשורי',
    dim: 'h',
    kind: 'go',
    rt: 'מקום להניח ראשי קורות: סימן שיגביה לגובה עלייה.',
    rashi: 'גם לפי רש״י: חורים ונסרים להניח ראשי קורות, סימן שיגביה.',
  },
}

const steps: Step[] = [
  {
    line: 7,
    lane: 'c',
    kind: 'משנה',
    who: 'המשנה',
    title: 'מגלגלין עליו את הכל',
    short: 'סמך לו כותל אחר, מגלגלין עליו את הכל',
    mark: `סמך לו כותל אחר מגלגלין עליו את הכל כו'`,
    gloss:
      'המשנה: מי שהגביה את הכותל שבין החצרות מעל ארבע אמות, שכנו לא חייב להשתתף בתוספת. אבל אם השכן סמך לו כותל אחר, אפילו עוד לא נתן עליו תקרה, מגלגלים עליו את הכל: הוא משתתף בהוצאות התוספת. ואם סמך רק לחלק ממנה?',
    rashi: [],
    tosafot: [],
  },
  {
    line: 7,
    lane: 'a',
    kind: 'מימרא',
    who: 'רב הונא',
    set: { op: 'huna', sign: 'none' },
    title: 'חצי הוא הכול',
    short: 'סמך לפלגא, סמך לכולה',
    mark: `א"ר הונא סמך לפלגא סמך לכולה`,
    gloss:
      'השכן סמך כותל שלא הגיע לכל אורך התוספת או לכל גובהה. בכל זאת הוא משתתף בכולה, כאילו סמך לכולה. רש״י: מי שהתחיל, סופו לגמור.',
    rashi: ['7:1', '7:2', '7:3'],
    tosafot: ['7:1'],
  },
  {
    line: 7,
    lane: 'b',
    kind: 'מימרא',
    who: 'רב נחמן',
    set: { op: 'nachman', sign: 'none' },
    title: 'רק מה שסמך',
    short: 'למאי דסמך סמך, למאי דלא סמך לא סמך',
    mark: `ורב נחמן אמר למאי דסמך סמך למאי דלא סמך לא סמך`,
    gloss: 'השכן משתתף רק בחלק התוספת שסמך אליו, באורך ובגובה. בשאר הוא לא משתתף.',
    rashi: [],
    tosafot: ['7:1'],
  },
  {
    line: 8,
    lane: 'a',
    kind: 'מודה',
    who: 'רב הונא',
    set: { op: 'huna', sign: 'karna' },
    title: 'אלא אם הבנייה מסמנת שתיגמר',
    short: 'ומודה רב הונא בקרנא ולופתא',
    mark: `ומודה רב הונא בקרנא ולופתא`,
    gloss:
      'גם רב הונא מודה שהשכן משתתף רק במה שסמך, כשיש בבנייה סימן שהיא לא תימשך. לפי ר״ת: קרנא היא קצה הכותל שקופל לפינה, סימן שלא יאריך; לופתא היא ראש כותל צר, סימן שלא יגביה. לפי רש״י: שניהם יחד הם בנין קטן בקרן זוית, שאינו עשוי להימשך.',
    rashi: ['8:1'],
    tosafot: ['8:1'],
    tosafotNote: 'חולק על רש״י',
  },
  {
    line: 8,
    lane: 'b',
    kind: 'מודה',
    who: 'רב נחמן',
    set: { op: 'nachman', sign: 'afriza' },
    title: 'אלא אם הבנייה מסמנת שתימשך',
    short: 'ומודה ר״נ באפריזא ובקבעתא דכשורי',
    mark: `ומודה ר"נ באפריזא ובקבעתא דכשורי`,
    gloss:
      'גם רב נחמן מודה שהשכן משתתף בכל התוספת, כשיש בבנייה סימן שהיא תימשך. לפי ר״ת: אפריזא היא קצה כותל משונן, סימן שיאריך; קבעתא דכשורי היא מקום לראשי קורות, סימן שיגביה. לפי רש״י: שתיהן מקום לראשי קורות לאורך כל הכותל, אפריזא בעץ עבה וקבעתא בחורים ונסרים, ולכן משתתף בכל הגובה.',
    rashi: ['8:2', '8:3'],
    tosafot: ['8:1'],
    tosafotNote: 'חולק על רש״י',
  },
  {
    line: 9,
    lane: 'c',
    kind: 'מימרא',
    who: 'רב הונא',
    title: 'חורים לקורות אינם ראיה',
    short: 'בי כוי לא הוי חזקה',
    mark: `אמר רב הונא בי כוי לא הוי חזקה ואע"ג דעבד ליה הימלטי דא"ל אמינא לכי פייסת לי לא ליתרע אשיתאי`,
    gloss:
      'לפי רש״י: המגביה עשה בכותל חלונות לראשי קורות לצד שכנו, ואפילו חיזק אותם בנסרים עבים (הימלטי). אין זו ראיה שהשכן כבר השתתף בהוצאות. המגביה יכול לומר: עשיתי אותם מראש, כדי שכשתפייס אותי ותסמוך, לא אצטרך לנקב את כותלי.',
    rashi: ['9:1', '9:2'],
    tosafot: [],
  },
]

const OPSTEP: Record<string, number> = { huna: 1, nachman: 2 }
const opOf = (s: FigureState) => (s.op === 'nachman' ? 'nachman' : 'huna')
const signOf = (s: FigureState): string =>
  typeof s.sign === 'string' && s.sign in SIGNS ? s.sign : 'none'
const lenOf = (s: FigureState) => LENS[Number(s.len) || 0] ?? LENS[0]!
const hOf = (s: FigureState) => HEIGHTS[Number(s.h) === 0 ? 0 : 1]!

interface Pay {
  v: number
  src: string
  by: 'sign' | 'op'
}
function pay(s: FigureState, dim: 'len' | 'h'): Pay {
  const actual = dim === 'len' ? lenOf(s).v : hOf(s).v
  const sg = SIGNS[signOf(s)]!
  const here = sg.dim === dim
  const plain = dim === 'len' ? 'שורה 7' : 'שורה 7 · גם בגובה, לפי רש״י ותוספות'
  if (opOf(s) === 'huna') {
    if (here && sg.kind === 'stop')
      return { v: actual, src: `שורה 8 · ${sg.name}, לפי ר״ת`, by: 'sign' }
    if (here && sg.kind === 'go')
      return { v: 1, src: 'שורה 7 · הסימן לא משנה לרב הונא (משתמע)', by: 'op' }
    return { v: 1, src: plain, by: 'op' }
  }
  if (here && sg.kind === 'go')
    return {
      v: 1,
      src: `שורה 8 · ${sg.name}${sg.dim === 'h' ? ', לפי רש״י ור״ת' : ', לפי ר״ת'}`,
      by: 'sign',
    }
  if (here && sg.kind === 'stop')
    return { v: actual, src: 'שורה 7 · הסימן לא משנה לרב נחמן (משתמע)', by: 'op' }
  return { v: actual, src: plain, by: 'op' }
}

function verdict(s: FigureState) {
  const L = lenOf(s).v
  const H = hOf(s).v
  const l = pay(s, 'len')
  const h = pay(s, 'h')
  const share = l.v * h.v
  const main =
    share >= 0.999
      ? 'כל התוספת'
      : l.v === L && h.v === H
        ? 'רק מה שסמך'
        : l.v >= 0.999
          ? 'כל האורך, ובגובה רק מה שסמך'
          : 'כל הגובה, ובאורך רק מה שסמך'
  const bySign = l.by === 'sign' || h.by === 'sign'
  const step = bySign ? (opOf(s) === 'huna' ? 3 : 4) : OPSTEP[opOf(s)]!
  return { L, H, l, h, share, main, step }
}

function readout(s: FigureState): Readout {
  const v = verdict(s)
  const st = steps[v.step]!
  const sg = SIGNS[signOf(s)]!
  const dimText = (p: Pay, dim: 'len' | 'h') =>
    p.v >= 0.999
      ? dim === 'len'
        ? 'כל האורך'
        : 'כל הגובה'
      : `רק מה שסמך: ${dim === 'len' ? lenOf(s).name : hOf(s).name}`
  const rows = [
    { label: 'באורך', value: dimText(v.l, 'len'), src: v.l.src },
    { label: 'בגובה', value: dimText(v.h, 'h'), src: v.h.src },
    { label: 'מה שסמך', value: `${lenOf(s).name}, ${hOf(s).name}` },
    { label: 'הסימן', value: signOf(s) === 'none' ? 'אין סימן' : `${sg.name}: ${sg.rt}` },
  ]
  if (signOf(s) !== 'none') rows.push({ label: 'פירוש אחר', value: sg.rashi })
  return {
    outcome: v.share >= 0.999 ? 'a' : 'b',
    headLabel: 'השכן משתתף בהוצאות של',
    head: v.main,
    headSrc: `${Math.round(v.share * 100)}% מהתוספת שמעל 4 אמות`,
    rows,
    quote: `״${st.short}״`,
    cite: `${st.who} · בבא בתרא ו ע״א, שורה ${st.line}`,
  }
}

// stone courses on the +y face of a wall, with staggered joints
function courses(
  x0: number,
  x1: number,
  y: number,
  z0: number,
  z1: number,
  col: string,
  step: number,
): string {
  const joint = mix(col, 'k', 0.16)
  let s = ''
  for (let z = z0 + step; z < z1 - 0.05; z += step) s += seg(P(x0, y, z), P(x1, y, z), joint, 0.6)
  let row = 0
  for (let z = z0; z < z1 - 0.05; z += step, row++) {
    const top = Math.min(z + step, z1)
    for (let x = x0 + (row % 2 ? 0.9 : 1.8); x < x1 - 0.2; x += 1.8)
      s += seg(P(x, y, z), P(x, y, top), joint, 0.6)
  }
  return s
}

const X0 = 1
const WL = 20
const Y1 = 5.7
const Y2 = 6.3
const Z0 = 0.7
const Z4 = 4.7
const ZT = 7.7
const NY1 = 10.6
const NY2 = 11.2

const figure: Figure = {
  title: 'הכותל שבין החצרות',
  hint: 'בחרו שיטה, כמה מהתוספת השכן סומך, ואיזה סימן יש בבנייה שלו',
  controls: [
    {
      kind: 'choice',
      id: 'op',
      label: 'שיטה',
      options: [
        { value: 'huna', label: 'רב הונא', sub: 'סמך לפלגא, סמך לכולה' },
        { value: 'nachman', label: 'רב נחמן', sub: 'רק מה שסמך' },
      ],
    },
    {
      kind: 'scale',
      id: 'len',
      label: 'כמה מאורך הכותל השכן סומך',
      steps: LENS.map((x) => x.name),
      ticks: ['רבע', 'חצי', 'שלושה רבעים', 'הכול'],
    },
    {
      kind: 'choice',
      id: 'h',
      label: 'עד איזה גובה השכן סומך',
      options: [
        { value: '0', label: 'עד חצי התוספת', sub: 'לא הגיע לגובה הכותל' },
        { value: '1', label: 'עד ראש הכותל', sub: 'כל הגובה' },
      ],
    },
    {
      kind: 'choice',
      id: 'sign',
      label: 'סימן בבנייה של השכן · לפי פירוש ר״ת בתוספות',
      options: [
        { value: 'none', label: 'אין', sub: 'כותל רגיל' },
        { value: 'karna', label: 'קרנא', sub: 'הקצה קופל לפינה' },
        { value: 'lufta', label: 'לופתא', sub: 'הראש נבנה צר' },
        { value: 'afriza', label: 'אפריזא', sub: 'הקצה משונן' },
        { value: 'kevata', label: 'קבעתא דכשורי', sub: 'מקום לקורות' },
      ],
    },
  ],
  initial: { op: 'huna', len: 1, h: '1', sign: 'none' },
  station: () => 'wall',
  readout,
  token: () => '',
  scene({ state: s, mats: m }) {
    const v = verdict(s)
    const sign = signOf(s)
    const L = v.L
    const H = v.H
    const pl = v.l.v
    const ph = v.h.v
    const newTop = Z4 + (ZT - Z4) * H
    const xe = X0 + WL * L
    const d: string[] = []
    d.push(
      poly(
        [P(-0.3, -0.2, 0), P(22.6, -0.2, 0), P(22.8, 13.6, 0), P(-0.1, 13.6, 0)].map((p): Pt => [
          p[0] + 6,
          p[1] + 8,
        ]),
        '#000',
        'none',
        'opacity=".10"',
      ),
    )
    d.push(box(0, 0, 0, 22.5, 13.4, 0.7, m.base))
    const bt = tones(m.base)
    for (const [x, y] of [
      [0.5, 0.5],
      [22, 0.5],
      [0.5, 12.9],
      [22, 12.9],
    ] as const)
      d.push(dot(P(x, y, 0.7), 2, bt.dark, bt.edge))
    d.push(sideText(P(22.5, 6.7, 0.16), 'BAVA BATRA 6a · 7–9', 8.5, bt.hi))
    d.push(floorText(P(19.2, 2.0, 0.7), 'חצר המגביה', 11, bt.hi))
    d.push(floorText(P(12, 12.5, 0.7), 'חצר השכן', 11, bt.hi))
    // the dividing wall: up to four amot, and the raised part above it
    d.push(
      box(X0, Y1, Z0, WL, 0.6, Z4 - Z0, m.stone2),
      courses(X0, X0 + WL, Y2, Z0, Z4, m.stone2, 0.5),
    )
    d.push(
      box(X0, Y1, Z4, WL, 0.6, ZT - Z4, m.stone),
      courses(X0, X0 + WL, Y2, Z4, ZT, m.stone, 0.5),
    )
    // what the neighbour shares in, painted on the raised part
    const payCol = v.share >= 0.999 ? m.a : m.b
    const px1 = X0 + WL * pl
    const pz1 = Z4 + (ZT - Z4) * ph
    d.push(
      poly(
        [P(X0, Y2, Z4), P(px1, Y2, Z4), P(px1, Y2, pz1), P(X0, Y2, pz1)],
        payCol,
        mix(payCol, 'k', 0.4),
        'fill-opacity=".62"',
      ),
    )
    if (ph > 0.995)
      d.push(
        poly(
          [P(X0, Y1, ZT), P(px1, Y1, ZT), P(px1, Y2, ZT), P(X0, Y2, ZT)],
          payCol,
          mix(payCol, 'k', 0.4),
          'fill-opacity=".62"',
        ),
      )
    // what the neighbour actually leans on: dashed
    d.push(
      `<polygon points="${pts([P(X0, Y2, Z4), P(xe, Y2, Z4), P(xe, Y2, newTop), P(X0, Y2, newTop)])}" fill="none" stroke="${m.ink}" stroke-width="1.3" stroke-dasharray="5 3"/>`,
    )
    // the roof that is not built yet
    for (let x = X0 + 0.8; x < xe - 0.3; x += 2.2)
      d.push(
        seg(
          P(x, NY1, newTop),
          P(x, Y2, newTop),
          m.iron,
          2.4,
          'stroke-dasharray="6 4" opacity=".85"',
        ),
      )
    // a corner returned toward the other wall (karna) stands behind the new wall
    if (sign === 'karna')
      d.push(
        box(xe - 0.6, NY1 - 2.2, Z0, 0.6, 2.2, newTop - Z0, m.wood),
        courses(xe - 0.6, xe, NY1, Z0, newTop, m.wood, 0.5),
      )
    // the neighbour's wall
    d.push(
      box(X0, NY1, Z0, WL * L, 0.6, newTop - Z0, m.wood),
      courses(X0, xe, NY2, Z0, newTop, m.wood, 0.5),
    )
    const nt = tones(m.wood)
    if (sign === 'lufta')
      d.push(box(X0, NY1 + 0.17, newTop, WL * L, 0.26, 0.32, mix(m.wood, 'k', 0.18)))
    if (sign === 'afriza') {
      let k = 0
      for (let z = Z0; z + 0.5 <= newTop + 0.01; z += 0.5, k++)
        if (k % 2 === 0) d.push(box(xe, NY1 + 0.05, z, 0.55, 0.5, 0.5, m.wood))
    }
    if (sign === 'kevata')
      for (let x = X0 + 0.7; x < xe - 0.5; x += 1.5)
        d.push(
          poly(
            [
              P(x, NY1 + 0.13, newTop),
              P(x + 0.42, NY1 + 0.13, newTop),
              P(x + 0.42, NY1 + 0.47, newTop),
              P(x, NY1 + 0.47, newTop),
            ],
            nt.inside,
            nt.edge,
          ),
        )
    // where the building is expected to reach: the shape he pays for
    const gl = Math.max(pl, L)
    const gh = Math.max(ph, H)
    if (gl > L + 0.01 || gh > H + 0.01) {
      const gx = X0 + WL * gl
      const gz = Z4 + (ZT - Z4) * gh
      d.push(
        `<polyline points="${pts([P(X0, NY2, newTop), P(X0, NY2, gz), P(gx, NY2, gz), P(gx, NY2, Z0)])}" fill="none" stroke="${m.ink}" stroke-width="1.2" stroke-dasharray="3 3" opacity=".8"/>`,
      )
      d.push(
        `<polyline points="${pts([P(X0, NY2, gz), P(X0, NY1, gz), P(gx, NY1, gz), P(gx, NY2, gz)])}" fill="none" stroke="${m.ink}" stroke-width="1" stroke-dasharray="3 3" opacity=".55"/>`,
      )
    }

    const Lb: string[] = []
    const wt = P(X0 + WL * 0.84, Y1, ZT)
    Lb.push(callout(wt, wt[0] + 34, wt[1] - 58, 'הכותל שבין החצרות', 'הוגבה מעל 4 אמות'))
    const a0 = P(X0 + WL, Y1, Z0)
    const a4 = P(X0 + WL, Y1, Z4)
    const aT = P(X0 + WL, Y1, ZT)
    const dx = 14
    const tick = (q: Pt) =>
      `<polyline points="${r1(q[0] + dx - 4)},${r1(q[1])} ${r1(q[0] + dx + 4)},${r1(q[1])}" class="an-dim"/>`
    Lb.push(
      `<polyline points="${r1(a0[0] + dx)},${r1(a0[1])} ${r1(aT[0] + dx)},${r1(aT[1])}" class="an-dim"/>` +
        tick(a0) +
        tick(a4) +
        tick(aT),
    )
    Lb.push(
      `<text x="${r1(a0[0] + dx + 8)}" y="${r1((a0[1] + a4[1]) / 2)}" text-anchor="end" class="an-lbl">4 אמות</text><text x="${r1(a0[0] + dx + 8)}" y="${r1((a0[1] + a4[1]) / 2 + 14)}" text-anchor="end" class="an-lbl-s">שניהם משתתפים</text>`,
    )
    Lb.push(
      `<text x="${r1(aT[0] + dx + 8)}" y="${r1((aT[1] + a4[1]) / 2)}" text-anchor="end" class="an-lbl">התוספת</text><text x="${r1(aT[0] + dx + 8)}" y="${r1((aT[1] + a4[1]) / 2 + 14)}" text-anchor="end" class="an-lbl-s">עליה המחלוקת</text>`,
    )
    const nw = P(X0 + Math.min(2.2, (WL * L) / 2), NY2, Z0 + 0.6)
    Lb.push(
      callout(nw, nw[0] - 24, nw[1] + 62, 'הכותל שהשכן סמך', `${lenOf(s).name} · ${hOf(s).name}`),
    )
    const rf = P(X0 + 0.8, NY1 - 0.4, newTop)
    Lb.push(callout(rf, rf[0] - 100, rf[1] + 4, 'תקרה, עוד לא נבנתה', 'המשנה: אף על פי שלא נתן'))
    if (sign !== 'none') {
      const sp =
        sign === 'karna'
          ? P(xe - 0.3, NY1 - 1.1, newTop)
          : sign === 'afriza'
            ? P(xe + 0.5, NY2, Z0 + 1.2)
            : P(xe - Math.min(2, (WL * L) / 3), NY1 + 0.3, newTop + 0.3)
      const sg = SIGNS[sign]!
      Lb.push(
        callout(
          sp,
          sp[0] + 58,
          sp[1] + 64,
          sg.name,
          sg.kind === 'stop' ? 'סימן שהבנייה נגמרה · ר״ת' : 'סימן שהבנייה תימשך · ר״ת',
        ),
      )
    }
    const tp = P(X0 + WL * 0.3, Y1, ZT)
    Lb.push(leader(tp, [tp[0] - 14, tp[1] - 48]))
    Lb.push(
      tag(
        tp[0] - 24,
        tp[1] - 60,
        `משתתף ב-${Math.round(v.share * 100)}% מהתוספת`,
        v.share >= 0.999 ? 'a' : 'b',
      ),
    )
    const st = steps[v.step]!
    return {
      defs: '',
      scene: d.join(''),
      labels: Lb.join(''),
      route: [],
      aria: `לפי ${st.who}: השכן סמך ${lenOf(s).name}, ${hOf(s).name}${sign === 'none' ? '' : `, עם ${SIGNS[sign]!.name}`}. משתתף ב-${Math.round(v.share * 100)}% מהתוספת.`,
    }
  },
}

export const bavaBatra6a: Anatomy = {
  ref: 'Bava Batra 6a',
  title: 'סמך לחצי, משלם על הכול?',
  lede: 'אחד השכנים הגביה את הכותל שבין החצרות מעל ארבע אמות. השכן השני לא חייב להשתתף בתוספת, עד שהוא סומך אליה כותל משלו ומשתמש בה. ואם סמך רק לחלק ממנה? רב הונא: סמך לחצי, כאילו סמך לכולה. רב נחמן: רק מה שסמך. ושניהם מודים כשהבנייה עצמה מסמנת אם היא תימשך.',
  laneA: 'רב הונא: סמך לפלגא, סמך לכולה',
  laneB: 'רב נחמן: רק מה שסמך',
  steps,
  focus: 1,
  caveats: [
    'המכונה מריצה את פירוש רבינו תם לסימנים (תוספות). רש״י מפרש אותם אחרת, ופירושו מוצג בתוצאה כ״פירוש אחר״.',
    'אחוז ההשתתפות מניח שההוצאה לפי השטח. הדף לא אומר זאת.',
  ],
  parts: [
    {
      lines: [1, 2, 3, 4, 5, 6],
      name: 'פרעתיך בתוך זמני',
      sub: 'סוף הסוגיה מעמוד ה׳ ע״ב',
      text: 'השאלה נפתחה בעמוד הקודם: לווה שנתבע אחרי הזמן טוען ״פרעתי לפני הזמן״. יש חזקה שאין אדם פורע לפני הזמן, אבל הוא היה יכול לטעון ״פרעתי בזמן״ ולהיות נאמן. האם אומרים ״מה לי לשקר״ גם נגד חזקה? הגמרא מביאה שלוש ראיות ודוחה את שלושתן: בכותל שעד ארבע אמות ״כל שפא ושפא זמניה הוא״, כל שורת אבנים היא זמן פירעון; בסמיכה מעל ארבע אמות השכן אומר ״מי יימר דמחייבי לי רבנן״, מי אמר שחכמים יחייבו אותי; ו״אין לך בידי״ פירושו ״לא היו דברים מעולם״. בעמוד הזה השאלה לא מוכרעת.',
    },
    {
      lines: [7, 8, 9],
      name: 'סמך לפלגא',
      sub: 'המכונה והמהלך',
      text: 'השכן סמך כותל לחלק מן התוספת שמעל ארבע אמות. רב הונא: משתתף בכולה. רב נחמן: רק במה שסמך. רב הונא מודה כשהבנייה מסמנת שתיגמר, ורב נחמן מודה כשהיא מסמנת שתימשך. ורב הונא מוסיף: חלונות לקורות שעשה המגביה אינם ראיה שהשכן כבר שילם.',
    },
    {
      lines: [10, 11, 12, 13],
      name: 'חזקת תשמישים',
      sub: 'רב נחמן ורב יוסף, בשתי לשונות',
      text: 'מי שהחזיק בשימוש בכותל או בחצר של שכנו: האם שימוש קל נותן גם שימוש כבד? רב נחמן: החזיק להניח קורות דקות (הורדי), לא החזיק לקורות כבדות (כשורי); החזיק לכבדות, החזיק גם לדקות. רב יוסף: החזיק לדקות, החזיק גם לכבדות. וכן במים מן הגג: מי שהחזיק לטפטף לאורך כל הגג (נטפי) יכול לעשות מרזב (שפכי), שנוח יותר לבעל החצר; מי שהחזיק למרזב לא יחזור לטפטוף. רב יוסף: גם מן המרזב לטפטוף. ובלשון אחרת רב נחמן נותן חזקה לשני הכיוונים, חוץ מגג צריף של ענפי ערבה (צריפא דאורבני), שהטיפות ממנו צפופות; ורב יוסף מתיר גם אותו, ועשה כך מעשה. תוספות: חזקות כאלה נקנות מיד, לא בשלוש שנים.',
    },
    {
      lines: [14],
      name: 'המשכיר בית',
      sub: 'ממשיך בעמוד ב׳',
      text: 'רב נחמן בשם רבה בר אבוה פותח דין חדש: המשכיר בית לחבירו. ההמשך בעמוד הבא.',
    },
  ],
  figure,
}
