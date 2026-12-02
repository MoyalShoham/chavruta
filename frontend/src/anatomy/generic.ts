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
import type { Control, Figure, FigureState, Readout } from './types'

/**
 * A machine the model specified and the app draws: a source, a test station that differs by
 * opinion, and two bins. The model fills the specification (anatomy.py on the server checks it);
 * every shape here is the app's own.
 */
export interface MachineSpec {
  fits: boolean
  title: string
  hint: string
  token: 'crumb' | 'coin' | 'person' | 'scroll' | 'stone' | 'grain'
  source: string
  head_label: string
  outcome_a: string
  outcome_b: string
  inputs: { id: string; label: string; kind: 'scale' | 'choice' | 'toggle'; options: string[] }[]
  opinions: {
    id: string
    who: string
    sub: string
    line: number
    station: {
      kind: 'threshold' | 'condition' | 'selector' | 'always'
      input: string
      at: number
      label: string
    }
    rules: {
      when: { input: string; cmp: 'eq' | 'ne' | 'gte' | 'lte'; value: number }[]
      outcome: 'a' | 'b'
      head: string
      src: string
    }[]
  }[]
}
export interface Run {
  opinion: string
  values: { input: string; value: number }[]
}
type Opinion = MachineSpec['opinions'][number]
type Rule = Opinion['rules'][number]

const TESTS = {
  eq: (a: number, b: number) => a === b,
  ne: (a: number, b: number) => a !== b,
  gte: (a: number, b: number) => a >= b,
  lte: (a: number, b: number) => a <= b,
}

/** The first rule of an opinion whose conditions all hold. */
export function decide(o: Opinion, values: Record<string, number>): Rule | undefined {
  return o.rules.find((r) => r.when.every((c) => TESTS[c.cmp](values[c.input] ?? -1, c.value)))
}

/** Option indexes from the controls' state: a scale is a number, a choice a string, a toggle a boolean. */
export function valuesOf(spec: MachineSpec, s: FigureState): Record<string, number> {
  return Object.fromEntries(
    spec.inputs.map((i) => [
      i.id,
      i.kind === 'toggle' ? (s[i.id] === true ? 1 : 0) : Number(s[i.id]) || 0,
    ]),
  )
}

/** The controls' state that a step's run sets. */
export function stateOf(spec: MachineSpec, run: Run): FigureState {
  const out: FigureState = {}
  if (run.opinion) out.op = run.opinion
  for (const v of run.values) {
    const i = spec.inputs.find((x) => x.id === v.input)
    if (i)
      out[i.id] =
        i.kind === 'toggle' ? v.value === 1 : i.kind === 'choice' ? String(v.value) : v.value
  }
  return out
}

const crumbR = 5

export function genericFigure(spec: MachineSpec, quotes: Record<string, string>): Figure {
  const opinionOf = (s: FigureState): Opinion =>
    spec.opinions.find((o) => o.id === s.op) ?? (spec.opinions[0] as Opinion)
  const outcomeOf = (s: FigureState): { rule: Rule; o: Opinion; v: Record<string, number> } => {
    const o = opinionOf(s)
    const v = valuesOf(spec, s)
    return { rule: decide(o, v) ?? { when: [], outcome: 'b', head: '', src: '' }, o, v }
  }
  const tokenColor = (m: Mats) =>
    spec.token === 'coin'
      ? m.brass
      : spec.token === 'stone'
        ? m.stone2
        : spec.token === 'scroll'
          ? m.milk
          : m.crumb
  const token = (m: Mats, x: number, y: number) => {
    if (spec.token === 'person') {
      const t = tones(m.slate)
      return `<circle cx="${r1(x)}" cy="${r1(y - 12)}" r="3.8" fill="${t.top}" stroke="${t.edge}" stroke-width=".7"/><rect x="${r1(x - 3.6)}" y="${r1(y - 7.5)}" width="7.2" height="9.5" rx="3.2" fill="${m.slate}" stroke="${t.edge}" stroke-width=".7"/>`
    }
    return lump(x, y, spec.token === 'grain' ? 3.2 : crumbR, tokenColor(m))
  }

  const controls: Control[] = [
    {
      kind: 'choice',
      id: 'op',
      label: 'שיטה',
      options: spec.opinions.map((o) => ({ value: o.id, label: o.who, sub: o.sub })),
    },
    ...spec.inputs.map((i): Control => {
      if (i.kind === 'scale')
        return {
          kind: 'scale',
          id: i.id,
          label: i.label,
          steps: i.options,
          ticks: [i.options[0] ?? '', i.options[i.options.length - 1] ?? ''],
        }
      if (i.kind === 'toggle')
        return {
          kind: 'toggle',
          id: i.id,
          label: i.label,
          sub: `${i.options[0]} / ${i.options[1]}`,
        }
      return {
        kind: 'choice',
        id: i.id,
        label: i.label,
        options: i.options.map((name, k) => ({ value: String(k), label: name, sub: '' })),
      }
    }),
  ]
  const initial: FigureState = { op: spec.opinions[0]?.id ?? '' }
  for (const i of spec.inputs)
    initial[i.id] = i.kind === 'toggle' ? false : i.kind === 'choice' ? '0' : 0

  const readout = (s: FigureState): Readout => {
    const { rule, o, v } = outcomeOf(s)
    return {
      outcome: rule.outcome,
      headLabel: spec.head_label,
      head: rule.head,
      headSrc: rule.src,
      rows: [
        ...spec.inputs.map((i) => ({ label: i.label, value: i.options[v[i.id] ?? 0] ?? '' })),
        { label: 'התחנה', value: o.station.label },
      ],
      quote: quotes[o.id] ? `״${quotes[o.id]}״` : o.sub,
      cite: `${o.who} · שורה ${o.line}`,
    }
  }

  const station = (
    o: Opinion,
    v: Record<string, number>,
    dz: number,
    opacity: number,
    m: Mats,
  ): string => {
    const kind = o.station.kind
    let out = `<g opacity="${Math.round(opacity * 100) / 100}">`
    if (kind === 'threshold') {
      const z = 4.0 + dz
      const t = tones(m.brass)
      out += box(2.2, 9.8, z, 5.6, 3.2, 0.35, m.brass)
      const hole: Pt[] = []
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2
        hole.push(P(5 + 0.42 * Math.cos(a), 11.3 + 0.64 * Math.sin(a), z + 0.35))
      }
      out += poly(hole, t.inside, t.edge)
      const at = spec.inputs.find((i) => i.id === o.station.input)?.options[o.station.at] ?? ''
      out += floorText(
        P(5, 12.45, z + 0.35),
        at.length > 14 ? `${at.slice(0, 13)}…` : at,
        9,
        t.edge,
      )
    } else if (kind === 'condition') {
      const z = 1.1 + dz
      const gt = tones(m.glass)
      const holds = (v[o.station.input] ?? -1) === o.station.at
      out += box(3, 10.2, 0.7, 4, 2.4, 0.4, m.steel)
      out +=
        seg(P(2.5, 9.9, z), P(2.5, 9.9, z + 3.1), gt.edge, 0.7) +
        seg(P(2.5, 9.9, z + 3.1), P(7.5, 9.9, z + 3.1), gt.edge, 0.7) +
        seg(P(2.5, 9.9, z + 3.1), P(2.5, 12.9, z + 3.1), gt.edge, 0.7)
      out += box(2.6, 10.0, z, 4.8, 2.8, 2.55, holds ? m.milk : m.water, { op: 0.92, nohi: true })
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
      out +=
        seg(P(2.5, 12.9, z + 3.1), P(7.5, 12.9, z + 3.1), gt.hi, 1) +
        seg(P(7.5, 9.9, z + 3.1), P(7.5, 12.9, z + 3.1), gt.hi, 1)
    } else if (kind === 'selector') {
      const z = 3.4 + dz
      const n = spec.inputs.find((i) => i.id === o.station.input)?.options.length ?? 2
      const k = v[o.station.input] ?? 0
      out += cyl(5, 11.3, z, z + 0.6, 1.5, m.brass, 'an-g-brass')
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (0.15 + (0.7 * i) / Math.max(1, n - 1))
        out += dot(
          P(5 + 1.25 * Math.cos(a), 11.3 + 1.25 * Math.sin(a), z + 0.6),
          i === k ? 2.4 : 1.4,
          i === k ? m.ink : tones(m.brass).dark,
          tones(m.brass).edge,
        )
      }
      const a = Math.PI * (0.15 + (0.7 * k) / Math.max(1, n - 1))
      out += seg(
        P(5, 11.3, z + 0.6),
        P(5 + 1.1 * Math.cos(a), 11.3 + 1.1 * Math.sin(a), z + 0.6),
        m.ink,
        2,
      )
    } else {
      const z = 4.0 + dz
      out +=
        box(2.2, 9.8, z, 5.6, 0.35, 0.35, m.brass) +
        box(2.2, 9.8, z, 0.35, 3.2, 0.35, m.brass) +
        box(7.45, 9.8, z, 0.35, 3.2, 0.35, m.brass) +
        box(2.2, 12.65, z, 5.6, 0.35, 0.35, m.brass)
    }
    return out + '</g>'
  }

  const route = (o: Opinion, a: boolean): Vec3[] => {
    const r: Vec3[] = [
      [5, 3.4, 5.25],
      [5, 5.2, 5.1],
      [5, 9.7, 4.6],
    ]
    const kind = o.station.kind
    if (kind === 'threshold') {
      if (a) r.push([5, 10.6, 4.6], [5, 13.3, 4.55])
      else r.push([5, 11.3, 4.5], [5, 11.3, 3.5], [5, 13.3, 3.75])
    } else if (kind === 'condition')
      r.push([5, 10.6, 4.4], [5, 11.3, 2.3], [5, 12.5, 3.9], [5, 13.3, 3.8])
    else if (kind === 'selector') r.push([5, 11.3, 4.4], [5, 13.3, 3.8])
    else r.push([5, 11.3, 4.0], [5, 13.3, 3.8])
    if (a) r.push([4.3, 14.5, 3.55], [2.7, 17.0, 3.05], [2.6, 18.3, 2.3])
    else r.push([5.7, 14.5, 3.55], [7.3, 17.0, 3.05], [7.4, 18.3, 2.3])
    return r
  }

  return {
    title: spec.title,
    hint: spec.hint,
    controls,
    initial,
    station: (s) => `${opinionOf(s).station.kind}:${opinionOf(s).id}`,
    readout,
    token: (_s, m, x, y) => token(m, x, y),
    scene({ state: s, mats: m, swap, collected }) {
      const { rule, o, v } = outcomeOf(s)
      const a = rule.outcome === 'a'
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
      ] as const)
        d.push(dot(P(x, y, 0.7), 2, bt.dark, bt.edge))
      d.push(sideText(P(10, 11, 0.16), 'WRITTEN BY CLAUDE', 8.5, bt.hi))
      // the source, with what goes in
      d.push(box(3.3, 1.3, 0.7, 3.4, 3.4, 1.6, m.iron))
      d.push(cyl(5, 3, 2.3, 5.3, 2.3, m.iron, 'an-g-iron', { inner: 0.86 }))
      const R = rnd(7)
      const pile: [number, number][] = []
      for (let i = 0; i < 9; i++) {
        const ang = R() * Math.PI * 2
        const q = Math.sqrt(R()) * 1.35
        pile.push([5 + q * Math.cos(ang), 3 + q * Math.sin(ang)])
      }
      pile.sort((p, q) => p[0] + p[1] - (q[0] + q[1]))
      for (const [x, y] of pile) {
        const c = P(x, y, 5.12)
        d.push(
          spec.token === 'person'
            ? lump(c[0], c[1], 3.4, m.slate)
            : lump(c[0], c[1], 3.4 + R() * 1.6, tokenColor(m)),
        )
      }
      d.push(trough(4.25, 5.75, 5.1, 5.0, 0, 9.7, 4.5, m.steel))
      const post = (x: number, y: number) => box(x, y, 0.7, 0.45, 0.45, 6.6, m.steel)
      d.push(post(1.5, 9.2), post(1.5, 13.5), post(8.2, 9.2))
      if (swap) {
        const from = spec.opinions.find((x) => `${x.station.kind}:${x.id}` === swap.from) ?? o
        const to = spec.opinions.find((x) => `${x.station.kind}:${x.id}` === swap.to) ?? o
        if (swap.p < 0.5) d.push(station(from, v, ease(swap.p / 0.5) * 6, 1 - swap.p / 0.5, m))
        else d.push(station(to, v, (1 - ease((swap.p - 0.5) / 0.5)) * 6, (swap.p - 0.5) / 0.5, m))
      } else d.push(station(o, v, 0, 1, m))
      const fx = a ? -0.95 : 0.95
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
            spec.token === 'person'
              ? m.slate
              : blend(tokenColor(m), m.milk, kind === 'a' ? 0 : 0.3),
          )
        }
        if (rule.outcome === kind)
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
      const first = spec.inputs[0]
      L.push(
        callout(
          [pot.x + pot.rx, pot.y],
          pot.x + pot.rx + 46,
          pot.y - 46,
          spec.source,
          first ? (first.options[v[first.id] ?? 0] ?? '') : undefined,
        ),
      )
      const sp = P(1.72, 9.42, 7.7)
      L.push(callout(sp, sp[0] - 84, sp[1] - 30, o.station.label, `${o.who} · שורה ${o.line}`))
      const bb = P(0.6, 16.4, 2.7)
      const gb = P(9.4, 20.4, 0.7)
      L.push(
        leader(bb, [bb[0] - 26, bb[1] - 36]) +
          tag(bb[0] - 30, bb[1] - 50, spec.outcome_a, a ? 'a' : 'off'),
      )
      L.push(
        leader(gb, [gb[0] + 30, gb[1] + 22]) +
          tag(gb[0] + 60, gb[1] + 34, spec.outcome_b, a ? 'off' : 'b'),
      )
      return {
        defs: grad('an-g-iron', m.iron) + grad('an-g-brass', m.brass),
        scene: d.join(''),
        labels: L.join(''),
        route: route(o, a),
        aria: `לפי ${o.who}: ${spec.inputs.map((i) => `${i.label}: ${i.options[v[i.id] ?? 0] ?? ''}`).join(', ')}. התוצאה: ${rule.head}.`,
      }
    },
  }
}
