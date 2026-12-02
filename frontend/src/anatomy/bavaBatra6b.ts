import {
  box,
  callout,
  cyl,
  dot,
  ell,
  grad,
  leader,
  P,
  poly,
  pts,
  r1,
  seg,
  sideText,
  tag,
  tones,
  U,
  type Mats,
  type Pt,
  type Vec3,
} from './iso'
import type { Anatomy, Figure, FigureState, Readout, Step } from './types'

/* Bava Batra 6b, lines 8-10: how high the wall between a roof and a courtyard, and what for. */

// heights in drawing units (1 unit = 3 tefachim); the two low ones have no measure in the Gemara
const HEIGHTS = [
  { u: 0, name: 'בלי מחיצה', schem: false },
  { u: 0.5, name: 'מסיפס, שפה נמוכה', schem: true },
  { u: 1.6, name: 'כדי שגדי לא יזדקר', schem: true },
  { u: 10 / 3, name: 'עשרה טפחים', schem: false },
  { u: 8, name: 'ארבע אמות', schem: false },
]
interface Case {
  mine: string
  theirs: string
  mineKind: 'roof' | 'yard'
  theirKind: 'roof' | 'yard'
  theirH: number
}
const CASES: Record<string, Case> = {
  roofyard: {
    mine: 'הגג שלי',
    theirs: 'החצר של החבר',
    mineKind: 'roof',
    theirKind: 'yard',
    theirH: 0.25,
  },
  roofroof: {
    mine: 'הגג שלי',
    theirs: 'הגג של החבר',
    mineKind: 'roof',
    theirKind: 'roof',
    theirH: 3.6,
  },
  yardroof: {
    mine: 'החצר שלי, גבוהה',
    theirs: 'הגג של החבר, נמוך',
    mineKind: 'yard',
    theirKind: 'roof',
    theirH: 2,
  },
}

const steps: Step[] = [
  {
    line: 8,
    lane: 'a',
    kind: 'מימרא',
    who: 'שמואל',
    set: { op: 'shmuel', cse: 'roofyard', focus: '' },
    title: 'ארבע אמות מול חצר',
    short: 'גג הסמוך לחצר חבירו עושה לו מעקה גבוה ד׳ אמות',
    mark: `אמר ר"נ אמר שמואל גג הסמוך לחצר חבירו עושה לו מעקה גבוה ד' אמות אבל בין גג לגג לא`,
    gloss:
      'רב נחמן מוסר בשם שמואל: מי שגגו סמוך לחצר של חברו בונה על הגג מעקה בגובה ארבע אמות, כדי שלא יראה לתוך החצר (רש״י: משום היזק ראיה). בין גג לגג לא צריך: בחצר משתמשים תמיד, ובגג לא, כך שמי שעולה לגג יכול להיזהר בעצמו (רש״י).',
    rashi: ['8:1', '8:2'],
    tosafot: [],
  },
  {
    line: 8,
    lane: 'a',
    kind: 'מימרא',
    who: 'רב נחמן',
    set: { op: 'nachman', cse: 'roofroof', focus: '' },
    title: 'בין גג לגג: עשרה טפחים',
    short: 'אינו זקוק לארבע אמות אבל זקוק למחיצת עשרה',
    mark: `ור"נ דידיה אמר אינו זקוק לארבע אמות אבל זקוק למחיצת עשרה`,
    gloss:
      'רב נחמן בשם עצמו: בין גג לגג אין צורך בארבע אמות (כך מפרש רש״י), אבל צריך מחיצה בגובה עשרה טפחים.',
    rashi: ['8:3'],
    tosafot: [],
  },
  {
    line: 9,
    lane: 'b',
    kind: 'שאלה · למאי?',
    who: 'הגמרא',
    set: { op: 'nachman', cse: 'roofroof', h: 3, focus: 'sight' },
    title: 'אם בשביל הראייה, צריך ארבע אמות',
    short: 'אי להיזק ראיה, ארבע אמות בעינן',
    mark: `למאי אי להיזק ראיה ארבע אמות בעינן`,
    gloss: 'בשביל מה עשרה טפחים? אם כדי שלא יראה, עשרה טפחים לא מספיקים: לראייה צריך ארבע אמות.',
    rashi: [],
    tosafot: [],
  },
  {
    line: 9,
    lane: 'b',
    kind: 'אפשרות שנייה',
    who: 'הגמרא',
    set: { op: 'nachman', cse: 'roofroof', h: 1, focus: 'thief' },
    title: 'אם נגד גנב, מספיקה שפה נמוכה',
    short: 'אי לנתפס עליו כגנב, במסיפס בעלמא סגיא',
    mark: `אי לנתפס עליו כגנב במסיפס בעלמא סגיא`,
    gloss:
      'אם המחיצה נועדה לכך שמי שעובר אותה ייחשב גנב, די בשפה נמוכה שמסמנת את הגבול. אז למה עשרה?',
    rashi: [],
    tosafot: [],
  },
  {
    line: 9,
    lane: 'b',
    kind: 'אפשרות שלישית',
    who: 'הגמרא',
    set: { op: 'nachman', cse: 'roofroof', h: 2, focus: 'kid' },
    title: 'אם בשביל הגדיים, מספיק פחות',
    short: 'אי לגדיים וטלאים, בכדי שלא יזדקר בבת ראש סגי',
    mark: `אי לגדיים וטלאים בכדי שלא יזדקר בבת ראש סגי`,
    gloss:
      'אם כדי שגדיים וטלאים לא יקפצו מן הגג, די בגובה שלא יקפצו ממנו בבת ראש. גם זה פחות מעשרה טפחים.',
    rashi: [],
    tosafot: [],
  },
  {
    line: 9,
    lane: 'a',
    kind: 'תירוץ',
    who: 'הגמרא',
    set: { op: 'nachman', cse: 'roofroof', h: 3, focus: 'thief' },
    title: 'נגד גנב, ובלי תירוצים',
    short: 'במסיפס מצי משתמיט ליה, במחיצת עשרה לא מצי משתמיט ליה',
    mark: `לעולם לנתפס עליו כגנב במסיפס מצי משתמיט ליה [אמר ממצורי קממצירנא] במחיצת עשרה לא מצי משתמיט ליה`,
    gloss:
      'באמת נגד גנב. מי שנמצא מעבר לשפה נמוכה יכול להתחמק ולומר שנפל לו חפץ ונכנס לקחת אותו (רש״י). מי שעבר מחיצה של עשרה טפחים כבר לא יכול לטעון כך, והוא נתפס כגנב.',
    rashi: ['9:1', '9:2'],
    tosafot: [],
  },
  {
    line: 10,
    lane: 'b',
    kind: 'קושיא · מיתיבי',
    who: 'ברייתא',
    set: { op: 'nachman', cse: 'yardroof', h: 0, focus: '' },
    title: '״אין נזקקין לו״',
    short: 'אם היה חצרו למעלה מגגו של חבירו, אין נזקקין לו',
    mark: `מיתיבי אם היה חצרו למעלה מגגו של חבירו אין נזקקין לו מאי לאו אין נזקקין לו כלל`,
    gloss:
      'ברייתא: מי שהחצר שלו גבוהה מן הגג של חברו, אין מחייבים אותו לבנות (רש״י: את בעל החצר). משמע שלא צריך כלום, וזה נגד רב נחמן שמחייב עשרה טפחים.',
    rashi: ['10:1', '10:2'],
    tosafot: [],
  },
  {
    line: 10,
    lane: 'c',
    kind: 'תירוץ · מסקנה',
    who: 'הגמרא',
    set: { op: 'nachman', cse: 'yardroof', h: 3, focus: '' },
    title: 'לא ארבע אמות, אבל עשרה טפחים',
    short: 'אין נזקקין לד׳ אמות, אבל נזקקין למחיצת עשרה',
    mark: `לא אין נזקקין לד' אמות אבל נזקקין למחיצת עשרה`,
    gloss:
      'לא: הברייתא אומרת רק שאין צורך בארבע אמות. מחיצה של עשרה טפחים עדיין צריך, כדברי רב נחמן.',
    rashi: [],
    tosafot: [],
  },
]

const caseOf = (s: FigureState): Case => CASES[String(s.cse)] ?? CASES.roofyard!
const hOf = (s: FigureState): number => Math.max(0, Math.min(4, Number(s.h) || 0))

interface Need {
  lvl: number
  purpose: string | null
  why: string
  whySrc: string
  src: string
  step: number
  who: string
  whoSrc: string
}
function requirement(s: FigureState): Need {
  const c = String(s.cse)
  const shmuel = s.op !== 'nachman'
  if (c === 'roofroof')
    return shmuel
      ? {
          lvl: 0,
          purpose: null,
          why: 'בגג לא משתמשים תמיד',
          whySrc: 'רש״י על שורה 8',
          src: 'נאמר בשורה 8',
          step: 0,
          who: '',
          whoSrc: 'אין חובה',
        }
      : {
          lvl: 3,
          purpose: 'thief',
          why: 'שמי שעובר ייתפס כגנב',
          whySrc: 'שורה 9',
          src: 'נאמר בשורה 8',
          step: 5,
          who: '',
          whoSrc: 'הדף לא אומר',
        }
  if (c === 'yardroof')
    return shmuel
      ? {
          lvl: 0,
          purpose: null,
          why: '״אין נזקקין לו״ כפשוטו',
          whySrc: 'שורה 10',
          src: 'משתמע: הקושיא היא רק על רב נחמן',
          step: 6,
          who: '',
          whoSrc: 'אין חובה',
        }
      : {
          lvl: 3,
          purpose: 'thief',
          why: 'לא נגד ראייה, אלא נגד גנב',
          whySrc: 'שורות 9–10',
          src: 'נאמר בשורה 10',
          step: 7,
          who: 'בעל החצר',
          whoSrc: 'רש״י על שורה 10',
        }
  return {
    lvl: 4,
    purpose: 'sight',
    why: 'שלא יראה לתוך החצר',
    whySrc: 'רש״י על שורה 8',
    src: shmuel ? 'נאמר בשורה 8' : 'לפי רש״י, רב נחמן חולק רק בין גג לגג',
    step: 0,
    who: 'בעל הגג',
    whoSrc: 'שורה 8',
  }
}
interface Probe {
  ok: boolean | null
  text: string
}
function probes(s: FigureState): Record<'sight' | 'thief' | 'kid', Probe> {
  const h = hOf(s)
  return {
    sight: h >= 4 ? { ok: true, text: 'חסומה' } : { ok: false, text: 'רואה לצד השני' },
    thief:
      h === 0
        ? { ok: false, text: 'אין מחיצה לעבור' }
        : h < 3
          ? { ok: false, text: '״חפץ נפל, נכנסתי לקחת״' }
          : { ok: true, text: 'נתפס כגנב' },
    kid:
      h === 0
        ? { ok: false, text: 'קופץ' }
        : h === 1
          ? { ok: null, text: 'הגמרא לא אומרת' }
          : { ok: true, text: 'לא קופץ' },
  }
}

function readout(s: FigureState): Readout {
  const r = requirement(s)
  const meets = hOf(s) >= r.lvl
  const pr = probes(s)
  const st = steps[r.step]!
  const height = HEIGHTS[hOf(s)]!
  return {
    outcome: meets ? 'b' : 'a',
    headLabel: 'מה צריך לבנות',
    head: r.lvl === 0 ? 'לא צריך מחיצה' : HEIGHTS[r.lvl]!.name,
    headSrc: r.src,
    rows: [
      {
        label: 'המחיצה בציור',
        value: `${height.name}: ${r.lvl === 0 ? 'אין חובה לבנות' : meets ? 'מספיקה' : 'לא מספיקה'}`,
        src: height.schem ? 'גובה סכמטי, לא נקוב בגמרא' : undefined,
      },
      { label: 'הסיבה', value: r.why, src: r.whySrc },
      { label: 'מי בונה', value: r.who, src: r.whoSrc, muted: !r.who },
      {
        label: 'שלושת המבחנים',
        value: `ראייה: ${pr.sight.text} · גנב: ${pr.thief.text} · גדי: ${pr.kid.text}`,
        src: 'הגבהים לפי שורה 9',
      },
    ],
    quote: `״${st.short}״`,
    cite: `${st.who} · בבא בתרא ו ע״ב, שורה ${st.line}`,
  }
}

/* parts of this figure: a standing person, the same person as a hidden outline, a box's hidden
   outline, paving joints, a kid goat, a height gauge, and a walker */
function person(x: number, y: number, z: number, sc: number, col: string, gid: string): string {
  const t = tones(col)
  const hc = P(x, y, z + 6.35 * sc)
  const r = 0.6 * sc * U
  return (
    cyl(x, y, z, z + 5.2 * sc, 0.45 * sc, col, gid) +
    `<circle cx="${r1(hc[0])}" cy="${r1(hc[1])}" r="${r1(r)}" fill="${t.top}" stroke="${t.edge}" stroke-width=".8"/>` +
    `<ellipse cx="${r1(hc[0] - r * 0.3)}" cy="${r1(hc[1] - r * 0.35)}" rx="${r1(r * 0.35)}" ry="${r1(r * 0.22)}" fill="${t.hi}" opacity=".7"/>`
  )
}
function personHidden(x: number, y: number, z: number, sc: number, stroke: string): string {
  const a = ell(x, y, z + 5.2 * sc, 0.45 * sc)
  const b = ell(x, y, z, 0.45 * sc)
  const hc = P(x, y, z + 6.35 * sc)
  const r = 0.6 * sc * U
  return `<g fill="none" stroke="${stroke}" stroke-width="1" stroke-dasharray="3 3"><path d="M${r1(a.x - a.rx)},${r1(a.y)} L${r1(b.x - b.rx)},${r1(b.y)} A${r1(b.rx)},${r1(b.ry)} 0 0 0 ${r1(b.x + b.rx)},${r1(b.y)} L${r1(a.x + a.rx)},${r1(a.y)}"/><circle cx="${r1(hc[0])}" cy="${r1(hc[1])}" r="${r1(r)}"/></g>`
}
function hiddenBox(
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  stroke: string,
): string {
  return `<polygon points="${pts([P(x, y, z + h), P(x + w, y, z + h), P(x + w, y, z), P(x + w, y + d, z), P(x, y + d, z), P(x, y + d, z + h)])}" fill="none" stroke="${stroke}" stroke-width="1" stroke-dasharray="3 3"/>`
}
function pavers(
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  step: number,
  col: string,
): string {
  const e = tones(col).dark
  let s = ''
  for (let i = x + step; i < x + w - 0.01; i += step) s += seg(P(i, y, z), P(i, y + d, z), e, 0.6)
  for (let j = y + step; j < y + d - 0.01; j += step) s += seg(P(x, j, z), P(x + w, j, z), e, 0.6)
  return s
}
function goat(x: number, y: number, z: number, col: string): string {
  let s = ''
  for (const [lx, ly] of [
    [0.1, 0.06],
    [0.85, 0.06],
    [0.1, 0.28],
    [0.85, 0.28],
  ] as const)
    s += box(x + lx, y + ly, z, 0.12, 0.1, 0.55, col, { nohi: true })
  s +=
    box(x, y, z + 0.55, 1.05, 0.42, 0.45, col) +
    box(x + 0.95, y + 0.04, z + 0.8, 0.38, 0.34, 0.36, col)
  s += seg(P(x + 1.05, y + 0.12, z + 1.16), P(x + 0.98, y + 0.1, z + 1.45), tones(col).edge, 1.4)
  return s
}
function gauge(
  x: number,
  y: number,
  z: number,
  len: number,
  marks: { u: number; label: string }[],
  col: string,
): string {
  const t = tones(col)
  let s = box(x, y, z, 0.16, 0.16, len, col, { nohi: true })
  for (const m of marks) {
    const a = P(x + 0.16, y + 0.08, z + m.u)
    const b = P(x + 0.75, y + 0.08, z + m.u)
    const w = m.label.length * 6.6 + 8
    s +=
      seg(a, b, t.edge, 1.2) +
      `<rect x="${r1(b[0] + 2)}" y="${r1(b[1] - 9)}" width="${r1(w)}" height="16" rx="3" class="an-tick-bg"/><text x="${r1(b[0] + 2 + w / 2)}" y="${r1(b[1] + 3.5)}" text-anchor="middle" class="an-tick-t">${m.label}</text>`
  }
  return s
}
function walker(px: number, py: number, col: string): string {
  const t = tones(col)
  return `<circle cx="${r1(px)}" cy="${r1(py - 12)}" r="3.8" fill="${t.top}" stroke="${t.edge}" stroke-width=".7"/><rect x="${r1(px - 3.6)}" y="${r1(py - 7.5)}" width="7.2" height="9.5" rx="3.2" fill="${col}" stroke="${t.edge}" stroke-width=".7"/>`
}

const ZM = 4.2
const EYE: [number, number] = [3.2, 7.5]
const KID: [number, number] = [8.05, 7.6]
const WALL_Y = 8.2
const zn = (s: FigureState) => 0.6 + caseOf(s).theirH

function sightLine(s: FigureState) {
  const E: Vec3 = [EYE[0], EYE[1], ZM + 6.35]
  const T: Vec3 = [4.6, 14.5, zn(s) + 3]
  const k = (WALL_Y - E[1]) / (T[1] - E[1])
  const B: Vec3 = [E[0] + (T[0] - E[0]) * k, E[1] + (T[1] - E[1]) * k, E[2] + (T[2] - E[2]) * k]
  return { E, T, B, blocked: ZM + HEIGHTS[hOf(s)]!.u >= B[2] }
}
function route(s: FigureState): Vec3[] {
  const top = ZM + HEIGHTS[hOf(s)]!.u + 0.35
  const z2 = zn(s) + 0.05
  return [
    [6.6, 5.6, ZM],
    [6.6, 7.95, ZM],
    [6.6, 8.1, top],
    [6.6, 8.75, top],
    [6.6, 8.95, ZM + 0.05],
    [6.6, 10.6, z2],
    [6.6, 12.8, z2],
  ]
}
const focusOf = (s: FigureState): string | null =>
  (typeof s.focus === 'string' && s.focus) || requirement(s).purpose
const kindFor = (ok: boolean | null, on: boolean): 'a' | 'b' | 'off' =>
  !on || ok == null ? 'off' : ok ? 'b' : 'a'

const figure: Figure = {
  title: 'מכונת המעקה',
  hint: 'בחרו מקרה ושיטה, ושנו את גובה המחיצה',
  controls: [
    {
      kind: 'choice',
      id: 'cse',
      label: 'המקרה',
      options: [
        { value: 'roofyard', label: 'גג ליד חצר', sub: 'שורה 8' },
        { value: 'roofroof', label: 'גג ליד גג', sub: 'שורה 8' },
        { value: 'yardroof', label: 'חצר מעל גג', sub: 'שורה 10' },
      ],
    },
    {
      kind: 'choice',
      id: 'op',
      label: 'לפי',
      options: [
        { value: 'shmuel', label: 'שמואל', sub: 'אמר ר״נ אמר שמואל' },
        { value: 'nachman', label: 'רב נחמן', sub: 'דידיה' },
      ],
    },
    {
      kind: 'scale',
      id: 'h',
      label: 'גובה המחיצה',
      steps: HEIGHTS.map((x) => x.name),
      ticks: ['בלי', 'עשרה טפחים', 'ארבע אמות'],
    },
  ],
  initial: { cse: 'roofyard', op: 'shmuel', h: 3, focus: '' },
  station: () => 'wall',
  readout,
  token: (s: FigureState, m: Mats, x: number, y: number) =>
    walker(x, y, probes(s).thief.ok ? m.b : m.a),
  scene({ state: s, mats: m }) {
    const cs = caseOf(s)
    const hU = HEIGHTS[hOf(s)]!.u
    const Zn = zn(s)
    const pr = probes(s)
    const f = focusOf(s)
    const bt = tones(m.base)
    const st = tones(m.stone)
    const d: string[] = []
    d.push(
      poly(
        [P(-0.4, -0.2, 0), P(11.6, -0.2, 0), P(11.8, 21.6, 0), P(-0.2, 21.6, 0)].map((p): Pt => [
          p[0] + 6,
          p[1] + 8,
        ]),
        '#000',
        'none',
        'opacity=".10"',
      ),
    )
    d.push(box(0, 0, 0, 11, 21, 0.6, m.base))
    for (const [x, y] of [
      [0.5, 0.5],
      [10.5, 0.5],
      [0.5, 20.5],
      [10.5, 20.5],
      [0.5, 9.6],
      [10.5, 9.6],
    ] as const)
      d.push(dot(P(x, y, 0.6), 2, bt.dark, bt.edge))
    d.push(sideText(P(11, 10.5, 0.14), 'BAVA BATRA 6b · 8–10', 8.5, bt.hi))
    // my side: a house with its roof, or a raised courtyard on a retaining wall
    const yard = cs.mineKind === 'yard'
    d.push(box(1, 1, 0.6, 9, 8, 3.6, m.stone, { top: yard ? st.top : m.plaster }))
    if (yard) {
      d.push(pavers(1, 1, ZM, 9, 8, 1.5, m.stone))
      for (const z of [1.5, 2.4, 3.3])
        d.push(
          seg(P(10, 1, z), P(10, 9, z), st.dark, 0.6),
          seg(P(1, 9, z), P(10, 9, z), st.dark, 0.6),
        )
    } else {
      for (const y of [2.4, 5.6])
        d.push(
          poly(
            [P(10, y, 1.7), P(10, y + 1.2, 1.7), P(10, y + 1.2, 3.1), P(10, y, 3.1)],
            st.inside,
            st.edge,
          ),
        )
      d.push(box(2, 2, ZM, 1.3, 1.1, 0.12, m.steel, { nohi: true }))
    }
    // the person and the kid, who stand behind the wall
    d.push(person(EYE[0], EYE[1], ZM, 1, m.slate, 'an-g-slate'))
    d.push(goat(KID[0], KID[1], ZM, m.milk))
    // the wall
    if (hU > 0) d.push(box(1, WALL_Y, ZM, 9, 0.42, hU, m.brass))
    else d.push(seg(P(1, 8.4, ZM), P(10, 8.4, ZM), st.edge, 1.2, 'stroke-dasharray="4 4"'))
    if (hU > 1.2)
      d.push(
        personHidden(EYE[0], EYE[1], ZM, 1, m.ink2),
        hiddenBox(KID[0], KID[1], ZM, 1.33, 0.42, 1.2, m.ink2),
      )
    d.push(
      gauge(
        10.25,
        8.3,
        ZM,
        8.6,
        [
          { u: HEIGHTS[3]!.u, label: '10 טפחים' },
          { u: HEIGHTS[4]!.u, label: '4 אמות' },
        ],
        m.steel,
      ),
    )
    // the other side
    if (cs.theirKind === 'yard') {
      d.push(box(1, 10.2, 0.6, 9, 9.3, 0.25, m.stone), pavers(1, 10.2, 0.85, 9, 9.3, 1.5, m.stone))
      d.push(cyl(7.7, 16.8, 0.85, 1.8, 0.85, m.stone, 'an-g-stone', { inner: 0.72 }))
    } else {
      d.push(box(1, 10.2, 0.6, 9, 9.3, cs.theirH, m.stone, { top: m.plaster }))
      for (const y of [12, 15.6])
        d.push(
          poly(
            [
              P(10, y, 1.4),
              P(10, y + 1.2, 1.4),
              P(10, y + 1.2, Math.min(2.4, Zn - 0.4)),
              P(10, y, Math.min(2.4, Zn - 0.4)),
            ],
            st.inside,
            st.edge,
          ),
        )
      d.push(box(7.8, 16.6, Zn, 0.8, 0.8, 0.9, m.stone))
    }
    d.push(person(4.6, 14.5, Zn, 0.85, m.iron, 'an-g-iron'))
    // overlays: the line of sight, the kid's leap, and the path over the wall
    const sl = sightLine(s)
    const on = (k: string) => f === k
    const sCol = sl.blocked ? m.b : m.a
    const end = sl.blocked ? sl.B : sl.T
    const E = P(sl.E[0], sl.E[1], sl.E[2])
    const Q = P(end[0], end[1], end[2])
    d.push(seg(E, Q, sCol, 2, `opacity="${on('sight') ? 1 : 0.45}"`))
    if (sl.blocked)
      d.push(
        seg([Q[0] - 5, Q[1] - 5], [Q[0] + 5, Q[1] + 5], sCol, 2.2),
        seg([Q[0] - 5, Q[1] + 5], [Q[0] + 5, Q[1] - 5], sCol, 2.2),
      )
    else
      d.push(
        `<circle cx="${r1(Q[0])}" cy="${r1(Q[1])}" r="5" fill="none" stroke="${sCol}" stroke-width="2"/>`,
      )
    if (hOf(s) === 0) {
      const a = P(KID[0] + 0.5, KID[1] + 0.2, ZM + 1)
      const b = P(KID[0] + 0.6, 9.4, ZM + 1.8)
      const c = P(KID[0] + 0.7, 10.8, Zn + 0.3)
      d.push(
        `<path d="M${r1(a[0])},${r1(a[1])} Q${r1(b[0])},${r1(b[1])} ${r1(c[0])},${r1(c[1])}" fill="none" stroke="${m.a}" stroke-width="1.8" stroke-dasharray="3 3" opacity="${on('kid') ? 1 : 0.5}"/>`,
      )
    }
    const rt = route(s)
    d.push(
      `<polyline points="${pts(rt.map((p) => P(p[0], p[1], p[2])))}" fill="none" stroke="${pr.thief.ok ? m.b : m.a}" stroke-width="1.6" stroke-dasharray="1 5" stroke-linecap="round" opacity="${on('thief') ? 0.95 : 0.45}"/>`,
    )

    const L: string[] = []
    const mine = P(10, 1, ZM)
    const theirs = P(1, 19.5, Zn)
    L.push(callout(mine, mine[0] + 40, mine[1] - 34, cs.mine))
    L.push(callout(theirs, theirs[0] - 26, theirs[1] + 50, cs.theirs))
    const hd = P(EYE[0], EYE[1], ZM + 6.35)
    L.push(
      leader(hd, [hd[0] - 64, hd[1] - 30]) +
        tag(hd[0] - 100, hd[1] - 40, `ראייה: ${pr.sight.text}`, kindFor(pr.sight.ok, on('sight'))),
    )
    const kd = P(KID[0] + 1.2, KID[1] + 0.2, ZM + 1.2)
    L.push(
      leader(kd, [kd[0] + 40, kd[1] - 44]) +
        tag(kd[0] + 66, kd[1] - 56, `גדי: ${pr.kid.text}`, kindFor(pr.kid.ok, on('kid'))),
    )
    const last = rt[rt.length - 1]!
    const te = P(last[0], last[1], last[2])
    L.push(
      leader(te, [te[0] + 34, te[1] + 30]) +
        tag(te[0] + 70, te[1] + 42, `גנב: ${pr.thief.text}`, kindFor(pr.thief.ok, on('thief'))),
    )
    return {
      defs: grad('an-g-iron', m.iron) + grad('an-g-slate', m.slate) + grad('an-g-stone', m.stone),
      scene: d.join(''),
      labels: L.join(''),
      route: rt,
      showRoute: false,
      aria: `${cs.mine} ומולו ${cs.theirs}. מחיצה: ${HEIGHTS[hOf(s)]!.name}. ראייה: ${pr.sight.text}. גנב: ${pr.thief.text}. גדי: ${pr.kid.text}.`,
    }
  },
}

export const bavaBatra6b: Anatomy = {
  ref: 'Bava Batra 6b',
  title: 'כמה גבוה המעקה, ובשביל מה',
  lede: 'גג שגובל בחצר של חבר צריך מעקה. שמואל: ארבע אמות, כדי שלא יראה לתוך החצר. רב נחמן: בין גג לגג עשרה טפחים. הגמרא שואלת בשביל מה עשרה, ומגלה שכל מטרה מחייבת גובה אחר: לראייה ארבע אמות, נגד גנב עשרה טפחים, לגדיים פחות. המכונה בודקת את שלושתן על אותה מחיצה.',
  laneA: 'הדינים והתשובות',
  laneB: 'השאלות והקושיות',
  steps,
  focus: 3,
  caveats: [
    'שרב נחמן חולק רק בין גג לגג, ומול חצר מודה לשמואל, הוא לפי רש״י.',
    'הגובה של ״מסיפס״ ושל ״כדי שלא יזדקר״ אינו נקוב בגמרא: הם מצוירים באופן סכמטי, והסדר ביניהם הוא הנחה.',
    'לפי שמואל, חצר מעל גג אינה צריכה מחיצה כלל: משתמע, כי הקושיא בשורה 10 היא רק על רב נחמן.',
  ],
  parts: [
    {
      lines: [1],
      name: 'כותלי הבירה',
      sub: 'המשך מעמוד א׳',
      text: 'סוף דיון שהתחיל בעמוד א׳: מי ששכר חדר בבירה גדולה (רש״י), באילו חלקים שלה מותר לו להשתמש. הדעה שבתחילת השורה: בזיזים ובכתלים עד ארבע אמות, אבל לא בתרבץ אפדני, הגינה שלפני הטרקלין (רש״י). רב נחמן: גם בתרבץ אפדני, אבל לא ברחבה שמאחורי הבתים. רבא: גם ברחבה.',
    },
    {
      lines: [2],
      name: 'קורה לסוכה',
      sub: 'רבינא',
      text: 'רבינא: מי שהניח קורה על כותל של חברו בשביל צל, עד שלושים יום אין לו חזקה, ואחרי שלושים יש. אם זו סוכת מצווה: אחרי שבעה ימים. ואם חיבר אותה בטיט: חזקה מיד.',
    },
    {
      lines: [3, 4, 5, 6, 7],
      name: 'מעקה מול מעקה',
      sub: 'אביי',
      text: 'אביי: שני בתים משני צדי רשות הרבים. כל אחד בונה מעקה על חצי גגו, לא זה מול זה, ומאריך מעט, כדי שלא יראה ישר לגג של חברו (רש״י). למה דווקא ברשות הרבים? שלא תאמר שיכול לומר לחברו: ממילא אתה צריך להיזהר מבני רשות הרבים. והוא עונה: הרבים רואים אותי ביום ולא בלילה, בעמידה ולא בישיבה, ורק כשהם מתכוונים, ואתה רואה אותי תמיד. ומה החידוש בחצי וחצי? כשאחד כבר בנה את חלקו (רש״י), השני לא יכול לומר לו: קח ממני את ההוצאה ובנה את כל המעקה אצלך. הראשון עונה: גם הקיר שלי ייפגע מהמשקל.',
    },
    {
      lines: [8, 9, 10],
      name: 'מחיצה בין גג לחצר',
      sub: 'המכונה והמהלך',
      text: 'כמה גבוהה המחיצה צריכה להיות, ובשביל מה. שמואל: ליד חצר ארבע אמות, נגד ראייה. רב נחמן: בין גג לגג עשרה טפחים, נגד גנב. תוספות על שורה 3 מקשרים אליו: מעקה מול מעקה של אביי הוא דווקא משני צדי רשות הרבים, אבל בין גג לגג לא.',
    },
    {
      lines: [11, 12],
      name: 'חצר מעל חצר',
      sub: 'רב הונא ורב חסדא',
      text: 'שתי חצרות, אחת גבוהה מהשנייה. רב הונא: התחתון בונה לבדו עד גובה הקרקע של העליון, ומשם העליון בונה איתו כלפי מעלה (רש״י). רב חסדא: העליון משתתף כבר מלמטה. ברייתא תומכת ברב חסדא, ובסופה ההלכה שהובאה בשורה 10: חצר שגבוהה מגג של חבר, אינו זקוק לו.',
    },
    {
      lines: [13],
      name: 'עילאי ותתאי',
      sub: 'ממשיך בדף ז׳ ע״א',
      text: 'שניים גרו זה מעל זה; לפי רש״י, אחים שחלקו בית ועלייה. הבית התחתון שקע, והתחתון אמר לעליון: בוא נבנה מחדש. העליון ענה: לי טוב כך. הדיון ממשיך בדף ז׳ ע״א.',
    },
  ],
  figure,
}
