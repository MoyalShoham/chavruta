/**
 * A small isometric drawing kit for the anatomy figures: solid parts with four-tone shading,
 * drawn back to front as SVG markup. Every string it returns is built here from numbers and from
 * the figures' own constant labels; nothing a user or a model wrote is ever passed through it.
 */

export type Vec3 = [number, number, number]
export type Pt = [number, number]

/** Material colors, read from the theme's --mat-* tokens, and the two outcome colors. */
export interface Mats {
  base: string
  iron: string
  steel: string
  brass: string
  wood: string
  stone: string
  stone2: string
  plaster: string
  slate: string
  water: string
  milk: string
  crumb: string
  glass: string
  ink: string
  ink2: string
  a: string
  b: string
}

export const C = Math.cos(Math.PI / 6)
export const S = 0.5
const SQ = Math.SQRT2
export const U = 19
const OX = 22 * C * U + 150
const OY = 3.5 * U + 84

/** World (x, y, z) to the page: x runs down to the right, y down to the left, z up. */
export const P = (x: number, y: number, z: number): Pt => [
  OX + (x - y) * C * U,
  OY + (x + y) * S * U - z * U,
]
export const r1 = (n: number): number => Math.round(n * 10) / 10
export const pts = (a: Pt[]): string => a.map((p) => `${r1(p[0])},${r1(p[1])}`).join(' ')

export function esc(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
}

function rgb(h: string): [number, number, number] {
  const s = (h || '#888888').trim()
  if (s.startsWith('rgb')) {
    const m = s.match(/[\d.]+/g) ?? ['136', '136', '136']
    return [Number(m[0]), Number(m[1]), Number(m[2])]
  }
  let x = s.replace('#', '')
  if (x.length === 3)
    x = x
      .split('')
      .map((c) => c + c)
      .join('')
  const n = parseInt(x, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const css = (a: number[]): string => `rgb(${a.map((v) => Math.round(v)).join(',')})`
export function mix(h: string, to: 'w' | 'k', f: number): string {
  const b = to === 'w' ? 255 : 0
  return css(rgb(h).map((v) => v + (b - v) * f))
}
export function blend(h1: string, h2: string, f: number): string {
  const b = rgb(h2)
  return css(rgb(h1).map((v, i) => v + ((b[i] ?? 0) - v) * f))
}

export interface Tones {
  top: string
  side: string
  dark: string
  edge: string
  hi: string
  inside: string
}
export function tones(h: string): Tones {
  return {
    top: mix(h, 'w', 0.2),
    side: h,
    dark: mix(h, 'k', 0.25),
    edge: mix(h, 'k', 0.6),
    hi: mix(h, 'w', 0.55),
    inside: mix(h, 'k', 0.5),
  }
}

export const poly = (a: Pt[], fill: string, edge: string, extra = ''): string =>
  `<polygon points="${pts(a)}" fill="${fill}" stroke="${edge}" stroke-width=".8" stroke-linejoin="round" ${extra}/>`
export const seg = (a: Pt, b: Pt, stroke: string, w = 0.8, extra = ''): string =>
  `<line x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" ${extra}/>`
export const dot = (p: Pt, r: number, fill: string, edge: string): string =>
  `<circle cx="${r1(p[0])}" cy="${r1(p[1])}" r="${r}" fill="${fill}" stroke="${edge}" stroke-width=".5"/>`

export interface BoxOpts {
  op?: number
  /** an open top, with walls this thick */
  open?: number
  inside?: string
  top?: string
  nohi?: boolean
}
/** A solid block from (x, y, z), w along x, d along y, h up. */
export function box(
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  col: string,
  o: BoxOpts = {},
): string {
  if (w <= 0 || d <= 0 || h <= 0) return ''
  const t = tones(col)
  const top = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)]
  const fy = [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)]
  const fx = [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)]
  let s = `<g opacity="${r1((o.op ?? 1) * 100) / 100}">`
  s += poly(fy, t.side, t.edge) + poly(fx, t.dark, t.edge)
  if (o.open) {
    const i = o.open
    s += poly(top, t.top, t.edge)
    s += poly(
      [
        P(x + i, y + i, z + h),
        P(x + w - i, y + i, z + h),
        P(x + w - i, y + d - i, z + h),
        P(x + i, y + d - i, z + h),
      ],
      o.inside ?? t.inside,
      t.edge,
    )
  } else s += poly(top, o.top ?? t.top, t.edge)
  if (!o.nohi)
    s +=
      seg(P(x + 0.05, y + d, z + h), P(x + w, y + d, z + h), t.hi, 0.7) +
      seg(P(x + w, y + 0.05, z + h), P(x + w, y + d, z + h), t.hi, 0.7)
  return s + '</g>'
}

export interface Ellipse {
  x: number
  y: number
  rx: number
  ry: number
}
/** A horizontal circle of radius r, as the ellipse it projects to. */
export function ell(cx: number, cy: number, z: number, r: number): Ellipse {
  const c = P(cx, cy, z)
  return { x: c[0], y: c[1], rx: r * SQ * C * U, ry: r * SQ * S * U }
}
/** An upright cylinder, shaded by the gradient `gid` (see grad). */
export function cyl(
  cx: number,
  cy: number,
  z0: number,
  z1: number,
  r: number,
  col: string,
  gid: string,
  o: { inner?: number; innerFill?: string } = {},
): string {
  const t = tones(col)
  const a = ell(cx, cy, z1, r)
  const b = ell(cx, cy, z0, r)
  const d = `M${r1(a.x - a.rx)},${r1(a.y)} L${r1(b.x - b.rx)},${r1(b.y)} A${r1(b.rx)},${r1(b.ry)} 0 0 0 ${r1(b.x + b.rx)},${r1(b.y)} L${r1(a.x + a.rx)},${r1(a.y)} A${r1(a.rx)},${r1(a.ry)} 0 0 1 ${r1(a.x - a.rx)},${r1(a.y)} Z`
  let s = `<path d="${d}" fill="url(#${gid})" stroke="${t.edge}" stroke-width=".8"/>`
  s += `<ellipse cx="${r1(a.x)}" cy="${r1(a.y)}" rx="${r1(a.rx)}" ry="${r1(a.ry)}" fill="${t.top}" stroke="${t.edge}" stroke-width=".8"/>`
  if (o.inner) {
    const i = ell(cx, cy, z1, r * o.inner)
    s += `<ellipse cx="${r1(i.x)}" cy="${r1(i.y)}" rx="${r1(i.rx)}" ry="${r1(i.ry)}" fill="${o.innerFill ?? t.inside}" stroke="${t.edge}" stroke-width=".6"/>`
  }
  return s
}
export function grad(id: string, col: string): string {
  return `<linearGradient id="${id}" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${mix(col, 'w', 0.28)}"/><stop offset=".42" stop-color="${col}"/><stop offset="1" stop-color="${mix(col, 'k', 0.38)}"/></linearGradient>`
}
/** A sloped trough from (xa..xb, y0, z0) to (xa+dx..xb+dx, y1, z1), with walls 0.35 high. */
export function trough(
  xa: number,
  xb: number,
  y0: number,
  z0: number,
  dx: number,
  y1: number,
  z1: number,
  col: string,
): string {
  const t = tones(col)
  const w = 0.35
  const A: Vec3 = [xa, y0, z0]
  const B: Vec3 = [xb, y0, z0]
  const Cc: Vec3 = [xb + dx, y1, z1]
  const D: Vec3 = [xa + dx, y1, z1]
  const up = (p: Vec3): Vec3 => [p[0], p[1], p[2] + w]
  const p = (q: Vec3): Pt => P(q[0], q[1], q[2])
  return (
    poly([p(A), p(D), p(up(D)), p(up(A))], t.side, t.edge) +
    poly([p(A), p(B), p(Cc), p(D)], t.inside, t.edge) +
    poly([p(B), p(Cc), p(up(Cc)), p(up(B))], t.dark, t.edge) +
    poly([p(D), p(Cc), p(up(Cc)), p(up(D))], t.side, t.edge) +
    seg(p(up(B)), p(up(Cc)), t.hi, 0.7)
  )
}
/** A small rounded lump: a crumb, a coin, a grain. */
export function lump(x: number, y: number, r: number, col: string): string {
  const t = tones(col)
  return (
    `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(r)}" ry="${r1(r * 0.74)}" fill="${col}" stroke="${t.edge}" stroke-width=".7"/>` +
    `<ellipse cx="${r1(x - r * 0.3)}" cy="${r1(y - r * 0.28)}" rx="${r1(r * 0.38)}" ry="${r1(r * 0.22)}" fill="${t.hi}" opacity=".75"/>`
  )
}
/** Text lying on the floor plane (along world x), as if engraved on a plate. */
export function floorText(at: Pt, text: string, size: number, fill: string, weight = 700): string {
  const c = r1(C * 100) / 100
  return `<text transform="matrix(${c},${S},${-c},${S},${r1(at[0])},${r1(at[1])})" font-size="${size}" text-anchor="middle" fill="${fill}" font-weight="${weight}" class="an-engrave">${esc(text)}</text>`
}
/** Text on a wall that faces +x (along world -y), as if engraved on its side. */
export function sideText(at: Pt, text: string, size: number, fill: string): string {
  const c = r1(C * 100) / 100
  return `<text transform="matrix(${c},${-S},0,1,${r1(at[0])},${r1(at[1])})" font-size="${size}" text-anchor="middle" fill="${fill}" class="an-engrave-mono" letter-spacing="1.2">${esc(text)}</text>`
}

/** A label chip; `kind` a or b fills it with that outcome's color, off leaves it plain. */
export function tag(x: number, y: number, text: string, kind: 'a' | 'b' | 'off'): string {
  const w = text.length * 7.4 + 20
  const h = 24
  return `<rect x="${r1(x - w / 2)}" y="${r1(y - h / 2)}" width="${r1(w)}" height="${h}" rx="4" class="an-tag-${kind}"/><text x="${r1(x)}" y="${r1(y + 4.5)}" text-anchor="middle" class="an-tag-t-${kind}">${esc(text)}</text>`
}
export function leader(a: Pt, b: Pt): string {
  return `<polyline points="${r1(a[0])},${r1(a[1])} ${r1(b[0])},${r1(b[1])}" class="an-leader"/>`
}
/** A dot on a part, a leader line, and a two-line label at (x, y). */
export function callout(anchor: Pt, x: number, y: number, text: string, sub?: string): string {
  let s = `<circle cx="${r1(anchor[0])}" cy="${r1(anchor[1])}" r="2.2" class="an-dot"/>`
  s += leader(anchor, [x, y])
  s += `<text x="${r1(x)}" y="${r1(y - 6)}" text-anchor="middle" class="an-lbl">${esc(text)}</text>`
  if (sub)
    s += `<text x="${r1(x)}" y="${r1(y + 9)}" text-anchor="middle" class="an-lbl-s">${esc(sub)}</text>`
  return s
}

/** The point a fraction t of the way along a polyline in world space. */
export function along(a: Vec3[], t: number): Vec3 {
  const L: number[] = []
  let tot = 0
  for (let i = 1; i < a.length; i++) {
    const p = a[i] as Vec3
    const q = a[i - 1] as Vec3
    const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
    L.push(d)
    tot += d
  }
  let s = t * tot
  for (let i = 0; i < L.length; i++) {
    const li = L[i] ?? 0
    if (s <= li) {
      const k = li ? s / li : 0
      const p = a[i] as Vec3
      const q = a[i + 1] as Vec3
      return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]
    }
    s -= li
  }
  return a[a.length - 1] ?? [0, 0, 0]
}
/** A repeatable sequence of numbers in [0, 1), so a drawing looks the same on every render. */
export function rnd(seed: number): () => number {
  let x = seed
  return () => (x = (x * 16807) % 2147483647) / 2147483647
}
export const ease = (k: number): number => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2)

export function readMats(el: Element): Mats {
  const cs = getComputedStyle(el)
  const g = (n: string, fallback: string) => cs.getPropertyValue(n).trim() || fallback
  return {
    base: g('--mat-base', '#7a8380'),
    iron: g('--mat-iron', '#474e53'),
    steel: g('--mat-steel', '#a2aaac'),
    brass: g('--mat-brass', '#b89a55'),
    wood: g('--mat-wood', '#9c7a52'),
    stone: g('--mat-stone', '#b9b2a3'),
    stone2: g('--mat-stone-2', '#a39a86'),
    plaster: g('--mat-plaster', '#d8d5cb'),
    slate: g('--mat-slate', '#35597c'),
    water: g('--mat-water', '#8cb7c8'),
    milk: g('--mat-milk', '#e4e6df'),
    crumb: g('--mat-crumb', '#c68a43'),
    glass: g('--mat-glass', '#cfe0e6'),
    ink: g('--ink', '#1a2130'),
    ink2: g('--ink-3', '#7a8294'),
    a: g('--an-a', '#a8711c'),
    b: g('--an-b', '#4f6e45'),
  }
}
