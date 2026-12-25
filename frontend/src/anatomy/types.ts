import type { Mats, Vec3 } from './iso'

/**
 * The anatomy of an amud: its sugyot, the give-and-take of its central sugya step by step, and
 * optionally a machine that runs that sugya's opinions. Written by hand for a few amudim; the text
 * itself always comes from the daf as the app reads it, and each step points into it by line.
 */
export interface Step {
  /** the line of the amud, as in "Berakhot 37b:6" */
  line: number
  /** a: the claim and what defends it; b: the challenges; c: the conclusion */
  lane: 'a' | 'b' | 'c'
  kind: string
  who: string
  title: string
  /** a few words of the line, for the map */
  short: string
  /** the exact words of the line this step is about; highlighted in the daf */
  mark: string
  /** what the step does, in plain words */
  gloss: string
  /** Rashi and Tosafot on this step, as the end of their refs ("6:7" for "Rashi on X 37b:6:7") */
  rashi: string[]
  tosafot: string[]
  tosafotNote?: string
  /** the machine state that shows this step, e.g. { op: 'rava' } */
  set?: FigureState
}

export interface Part {
  lines: number[]
  name: string
  sub: string
  text: string
}

export interface Anatomy {
  /** the amud, as the app names it: "Berakhot 37b" */
  ref: string
  title: string
  lede: string
  laneA: string
  laneB: string
  steps: Step[]
  /** the amud from first line to last, in parts; `focus` is the part the steps cover */
  parts: Part[]
  focus: number
  figure?: Figure
  /** written by the model in the app and checked against the text by code, not by hand */
  generated?: boolean
  /** points the analysis is unsure of, shown with it */
  caveats?: string[]
  /** a written anatomy: a draft until an admin checks it against the daf */
  review?: Review
}

export interface Review {
  status: 'draft' | 'reviewed'
  reviewedBy: string | null
  reviewedAt: string | null
  /** how many corrections a person made */
  corrections: number
  /** learners' open reports of mistakes; sent to the admin only */
  reports?: OpenReport[]
}

/** A learner's report of a mistake that no one has dealt with yet. */
export interface OpenReport {
  id: number
  /** the step it is about, from 0; null for the whole anatomy */
  step: number | null
  body: string
  created_at: string
}

export type FigureState = Record<string, string | number | boolean>

export interface ChoiceControl {
  kind: 'choice'
  id: string
  label: string
  options: { value: string; label: string; sub: string }[]
}
export interface ScaleControl {
  kind: 'scale'
  id: string
  label: string
  steps: string[]
  /** labels under the start, middle and end */
  ticks: string[]
}
export interface ToggleControl {
  kind: 'toggle'
  id: string
  label: string
  sub?: string
}
export type Control = ChoiceControl | ScaleControl | ToggleControl

export interface ReadoutRow {
  label: string
  value: string
  /** where the value comes from: "stated in line 5", "implied", "the daf does not say" */
  src?: string | undefined
  muted?: boolean
}
export interface Readout {
  /** which of the figure's two outcomes this state leads to */
  outcome: 'a' | 'b'
  headLabel: string
  head: string
  headSrc: string
  rows: ReadoutRow[]
  quote: string
  cite: string
}

export interface SceneArgs {
  state: FigureState
  mats: Mats
  /** the station being swapped for another one, and how far along */
  swap: { from: string; to: string; p: number } | null
  /** tokens that have arrived at each outcome so far */
  collected: Record<'a' | 'b', number>
}
export interface Scene {
  defs: string
  scene: string
  labels: string
  /** the path a token travels in this state, in world coordinates */
  route: Vec3[]
  /** false: the figure draws the route itself, in its own colors */
  showRoute?: boolean
  aria: string
}

/** A machine whose working is the sugya: it takes the controls' state and shows the outcome. */
export interface Figure {
  title: string
  hint: string
  controls: Control[]
  initial: FigureState
  /** the station shown in this state; a change of station is animated */
  station: (state: FigureState) => string
  readout: (state: FigureState) => Readout
  scene: (args: SceneArgs) => Scene
  /** the token that travels the route, drawn at (x, y) */
  token: (state: FigureState, mats: Mats, x: number, y: number) => string
}
