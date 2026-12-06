import { genericFigure, stateOf, type MachineSpec, type Run } from './generic'
import type { Anatomy, Step } from './types'

/** An anatomy as the API returns it: written by the model, checked by the server against the text. */
export interface AnatomyResponse {
  ref: string
  model: string
  created_at: string
  status?: 'draft' | 'reviewed'
  reviewed_by?: string | null
  reviewed_at?: string | null
  corrections?: number
  reports?: { id: number; step: number | null; body: string; created_at: string }[]
  anatomy: {
    title: string
    lede: string
    lane_a: string
    lane_b: string
    parts: { lines: number[]; name: string; sub: string; text: string }[]
    focus: number
    steps: (Omit<Step, 'set' | 'tosafotNote'> & { lane: 'a' | 'b' | 'c'; run?: Run })[]
    caveats: string[]
    machine?: MachineSpec
  }
}

export function fromApi(r: AnatomyResponse): Anatomy {
  const a = r.anatomy
  const m = a.machine?.fits && a.machine.opinions.length >= 2 ? a.machine : undefined
  // the words a step quotes, for the opinion it runs, shown in the machine's readout
  const quotes: Record<string, string> = {}
  for (const s of a.steps)
    if (s.run?.opinion && !quotes[s.run.opinion]) quotes[s.run.opinion] = s.short
  return {
    ref: r.ref,
    title: a.title,
    lede: a.lede,
    laneA: a.lane_a,
    laneB: a.lane_b,
    parts: a.parts,
    focus: a.focus,
    steps: a.steps.map((s) => ({
      line: s.line,
      lane: s.lane,
      kind: s.kind,
      who: s.who,
      title: s.title,
      short: s.short,
      mark: s.mark,
      gloss: s.gloss,
      rashi: s.rashi,
      tosafot: s.tosafot,
      ...(m && s.run && (s.run.opinion || s.run.values.length) ? { set: stateOf(m, s.run) } : {}),
    })),
    caveats: a.caveats,
    generated: true,
    review: {
      status: r.status ?? 'draft',
      reviewedBy: r.reviewed_by ?? null,
      reviewedAt: r.reviewed_at ?? null,
      corrections: r.corrections ?? 0,
      ...(r.reports ? { reports: r.reports } : {}),
    },
    ...(m ? { figure: genericFigure(m, quotes) } : {}),
  }
}
