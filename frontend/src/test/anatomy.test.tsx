import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { anatomies, anatomyOf } from '../anatomy'
import { fromApi } from '../anatomy/generated'
import { moveOf } from '../anatomy/moves'
import type { Mats } from '../anatomy/iso'
import type { Anatomy, FigureState } from '../anatomy/types'
import { AnatomyPanel } from '../components/Anatomy'
import { I18nProvider } from '../i18n'
import type { Sugya } from '../types'
import daf from './anatomy-daf.json'

/* The amudim as the app reads them from Sefaria (scripts/anatomy-fixture.py). */
const DAF = daf as Record<string, { lines: Record<string, string>; commentary: string[] }>

const MATS: Mats = {
  base: '#7d8582',
  iron: '#474e53',
  steel: '#a6adb0',
  brass: '#b89a55',
  wood: '#9c7a52',
  stone: '#b9b2a3',
  stone2: '#a39a86',
  water: '#8cb7c8',
  milk: '#e4e6df',
  crumb: '#c68a43',
  glass: '#cfe0e6',
  ink: '#1a2130',
  ink2: '#7a8294',
  plaster: '#d8d5cb',
  slate: '#35597c',
  a: '#a8731f',
  b: '#2c7a4b',
}

/** Every state the figure's controls can reach. */
function states(a: Anatomy): FigureState[] {
  let out: FigureState[] = [{}]
  for (const c of a.figure?.controls ?? []) {
    const values: (string | number | boolean)[] =
      c.kind === 'choice'
        ? c.options.map((o) => o.value)
        : c.kind === 'scale'
          ? c.steps.map((_, i) => i)
          : [false, true]
    out = out.flatMap((s) => values.map((v) => ({ ...s, [c.id]: v })))
  }
  return out
}

function sugyaOf(a: Anatomy): Sugya {
  const d = DAF[a.ref]!
  return {
    ref: a.ref,
    work: a.ref.replace(/ \d+[ab]$/, ''),
    source: 'sefaria',
    segments: Object.entries(d.lines).map(([n, text]) => ({
      ref: `${a.ref}:${n}`,
      texts: [{ language: 'he', version: 'v', license: 'CC-BY-SA', text }],
      commentary: d.commentary
        .filter((r) => r.split(' on ')[1]?.startsWith(`${a.ref}:${n}:`))
        .map((r) => ({
          ref: r,
          work: r.split(' on ')[0]!,
          language: 'he',
          text: `comment ${r}`,
          license: 'PD',
        })),
    })),
    notes: [],
    previous: null,
    next: null,
    attribution: [],
  }
}

describe.each(anatomies.map((a) => [a.ref, a] as const))('the anatomy of %s', (ref, a) => {
  const d = DAF[ref]

  it('gives every step a move type the map can colour and filter', () => {
    expect(a.steps.filter((x) => moveOf(x.kind) === null).map((x) => x.kind)).toEqual([])
  })

  it('points only at words that are in the daf, and at commentary that exists', () => {
    expect(d, `run scripts/anatomy-fixture.py "${ref}"`).toBeDefined()
    for (const s of a.steps) {
      const line = d!.lines[String(s.line)]
      expect(line, `${ref}:${s.line}`).toBeDefined()
      expect(line, `the mark of "${s.title}"`).toContain(s.mark)
      for (const id of s.rashi) expect(d!.commentary).toContain(`Rashi on ${ref}:${id}`)
      for (const id of s.tosafot) expect(d!.commentary).toContain(`Tosafot on ${ref}:${id}`)
    }
  })

  it('divides the whole amud into parts, in order, and focuses on the part the steps are in', () => {
    const all = a.parts.flatMap((p) => p.lines)
    expect(all).toEqual(Object.keys(d!.lines).map(Number))
    const focus = a.parts[a.focus]!
    for (const s of a.steps) expect(focus.lines).toContain(s.line)
  })

  it('sets the machine only to states its controls offer', () => {
    const controls = new Map((a.figure?.controls ?? []).map((c) => [c.id, c]))
    for (const s of a.steps)
      for (const [id, v] of Object.entries(s.set ?? {})) {
        const c = controls.get(id)
        expect(c !== undefined || id in (a.figure?.initial ?? {}), `control ${id}`).toBe(true)
        if (c?.kind === 'choice') expect(c.options.map((o) => o.value)).toContain(v)
      }
  })

  it('draws every state of the machine, and says where each result comes from', () => {
    if (!a.figure) return
    for (const s of states(a)) {
      const st = { ...a.figure.initial, ...s }
      const r = a.figure.readout(st)
      expect(['a', 'b']).toContain(r.outcome)
      expect(r.head).toBeTruthy()
      expect(r.headSrc).toBeTruthy()
      const sc = a.figure.scene({ state: st, mats: MATS, swap: null, collected: { a: 3, b: 3 } })
      expect(sc.scene + sc.labels).not.toMatch(/NaN|undefined/)
    }
  })
})

describe('the anatomy panel', () => {
  it('walks the give-and-take and shows each step with its line', () => {
    const a = anatomyOf('Berakhot 37b')!
    let step = 0
    const view = (i: number) => (
      <I18nProvider>
        <AnatomyPanel
          anatomy={a}
          sugya={sugyaOf(a)}
          step={i}
          onStep={(n) => (step = n)}
          onShowInDaf={() => undefined}
        />
      </I18nProvider>
    )
    const { rerender } = render(view(0))
    expect(screen.getByRole('heading', { name: a.title })).toBeInTheDocument()
    expect(screen.getByText('נוצר בידי Claude · לא מקור')).toBeInTheDocument()
    const map = document.querySelector<HTMLElement>('.an-flow')!
    fireEvent.click(within(map).getByRole('button', { name: /ראיה/ }))
    expect(step).toBe(1)
    rerender(view(1))
    expect(screen.getByRole('heading', { name: 'ראיה מן המנחות' })).toBeInTheDocument()
    expect(document.querySelector('.an-he-line mark')?.textContent).toBe(a.steps[1]!.mark)
    expect(screen.getByText('comment Rashi on Berakhot 37b:6:7')).toBeInTheDocument()
  })

  it('runs the opinion a step states in the machine', () => {
    const a = anatomyOf('Berakhot 37b')!
    render(
      <I18nProvider>
        <AnatomyPanel
          anatomy={a}
          sugya={sugyaOf(a)}
          step={8}
          onStep={() => undefined}
          onShowInDaf={() => undefined}
        />
      </I18nProvider>,
    )
    expect(screen.getByText('בורא מיני מזונות', { selector: 'strong' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /הפעל במכונה/ }))
    expect(document.getElementById('an-op-rava')).toBeChecked()
    expect(screen.getByText('המוציא לחם מן הארץ', { selector: 'strong' })).toBeInTheDocument()
  })
})

describe('the move types', () => {
  it('reads the type from the first part of the term, then from any part', () => {
    expect(moveOf('קושיא · מיתיבי')?.id).toBe('challenge')
    expect(moveOf('וכי תימא · ברייתא')?.id).toBe('challenge')
    expect(moveOf('תירוץ · מסקנה')?.id).toBe('answer')
    expect(moveOf('מסקנה · מאי הוה עלה')?.id).toBe('ruling')
    expect(moveOf('תיקו')?.id).toBe('ruling')
    expect(moveOf('אוקימתא')?.id).toBe('answer')
    expect(moveOf('דחייה')?.id).toBe('rejection')
    // used in more than one way, so drawn as "other" rather than guessed
    for (const kind of ['לשון', 'מעשה', 'שמע מינה']) expect(moveOf(kind)).toBeNull()
  })

  it('filters the map to one type of move, and back', () => {
    const a = anatomyOf('Berakhot 37b')!
    render(
      <I18nProvider>
        <AnatomyPanel
          anatomy={a}
          sugya={sugyaOf(a)}
          step={0}
          onStep={() => undefined}
          onShowInDaf={() => undefined}
        />
      </I18nProvider>,
    )
    const chips = screen.getByRole('group', { name: 'סוגי המהלכים בסוגיה' })
    const challenges = a.steps.filter((x) => moveOf(x.kind)?.id === 'challenge').length
    const chip = within(chips).getByRole('button', { name: new RegExp(`קושיא ${challenges}`) })
    fireEvent.click(chip)
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/טענה נגד דברים שנאמרו/)).toBeInTheDocument()
    expect(document.querySelectorAll('.an-node:not(.an-faded)')).toHaveLength(challenges)
    fireEvent.click(chip)
    expect(document.querySelectorAll('.an-node.an-faded')).toHaveLength(0)
  })
})

describe('an anatomy written by the model', () => {
  it('shows the map without a machine, and says it was written by Claude and checked by code', () => {
    const hand = anatomyOf('Berakhot 37b')!
    const a = fromApi({
      ref: 'Berakhot 37b',
      model: 'claude-opus-5-5',
      created_at: '2026-12-02T12:00:00Z',
      anatomy: {
        title: hand.title,
        lede: hand.lede,
        lane_a: hand.laneA,
        lane_b: hand.laneB,
        parts: hand.parts,
        focus: hand.focus,
        steps: hand.steps.map(({ set: _set, tosafotNote: _note, ...s }) => s),
        caveats: ['לפי רש״י'],
      },
    })
    expect(a.generated).toBe(true)
    expect(a.figure).toBeUndefined()
    render(
      <I18nProvider>
        <AnatomyPanel
          anatomy={a}
          sugya={sugyaOf(a)}
          step={0}
          onStep={() => undefined}
          onShowInDaf={() => undefined}
        />
      </I18nProvider>,
    )
    expect(screen.getByText(/נכתב בידי Claude ונבדק מול הטקסט בקוד/)).toBeInTheDocument()
    expect(screen.getByText('FIG. 1').nextSibling?.textContent).toBe('מהלך הסוגיה')
    expect(screen.queryByRole('button', { name: /הפעל במכונה/ })).toBeNull()
    expect(screen.getByText('לפי רש״י')).toBeInTheDocument()
  })
})

describe('a machine the model specified', () => {
  const machine = {
    fits: true,
    title: 'מכונת החביצא',
    hint: 'בחרו שיטה ושנו את הגודל',
    token: 'crumb' as const,
    source: 'אלפס עם חביצא',
    head_label: 'ברכה ראשונה',
    outcome_a: 'המוציא',
    outcome_b: 'בורא מיני מזונות',
    inputs: [
      {
        id: 'size',
        label: 'גודל הפירורים',
        kind: 'scale' as const,
        options: ['קטן', 'חצי זית', 'כזית'],
      },
      { id: 'look', label: 'נראה כלחם', kind: 'toggle' as const, options: ['לא', 'כן'] },
    ],
    opinions: [
      {
        id: 'yosef',
        who: 'רב יוסף',
        sub: 'לפי הגודל',
        line: 5,
        station: { kind: 'threshold' as const, input: 'size', at: 2, label: 'מסננת בגודל כזית' },
        rules: [
          {
            when: [{ input: 'size', cmp: 'gte' as const, value: 2 }],
            outcome: 'a' as const,
            head: 'המוציא',
            src: 'נאמר בשורה 5',
          },
          { when: [], outcome: 'b' as const, head: 'בורא מיני מזונות', src: 'נאמר בשורה 5' },
        ],
      },
      {
        id: 'rava',
        who: 'רבא',
        sub: 'לפי המראה',
        line: 10,
        station: { kind: 'condition' as const, input: 'look', at: 1, label: 'מבחן המראה' },
        rules: [
          {
            when: [{ input: 'look', cmp: 'eq' as const, value: 1 }],
            outcome: 'a' as const,
            head: 'המוציא',
            src: 'נאמר בשורה 10',
          },
          { when: [], outcome: 'b' as const, head: 'בורא מיני מזונות', src: 'משתמע משורה 10' },
        ],
      },
    ],
  }

  function generated(): Anatomy {
    const hand = anatomyOf('Berakhot 37b')!
    return fromApi({
      ref: 'Berakhot 37b',
      model: 'claude-opus-5-5',
      created_at: '2026-12-02T12:00:00Z',
      anatomy: {
        title: hand.title,
        lede: hand.lede,
        lane_a: hand.laneA,
        lane_b: hand.laneB,
        parts: hand.parts,
        focus: hand.focus,
        steps: hand.steps.map(({ set: _set, tosafotNote: _note, ...s }, i) => ({
          ...s,
          run:
            i === 0
              ? { opinion: 'yosef', values: [{ input: 'size', value: 2 }] }
              : i === 8
                ? { opinion: 'rava', values: [{ input: 'look', value: 0 }] }
                : { opinion: '', values: [] },
        })),
        caveats: [],
        machine,
      },
    })
  }

  it('decides each state by the rules, and draws every state', () => {
    const a = generated()
    const f = a.figure!
    expect(f.readout({ ...f.initial, op: 'yosef', size: 2 }).head).toBe('המוציא')
    expect(f.readout({ ...f.initial, op: 'yosef', size: 1 }).outcome).toBe('b')
    expect(f.readout({ ...f.initial, op: 'rava', look: true }).headSrc).toBe('נאמר בשורה 10')
    for (const s of states(a)) {
      const sc = f.scene({
        state: { ...f.initial, ...s },
        mats: MATS,
        swap: null,
        collected: { a: 2, b: 2 },
      })
      expect(sc.scene + sc.labels).not.toMatch(/NaN|undefined/)
      expect(sc.route.length).toBeGreaterThan(4)
    }
    expect(a.steps[0]!.set).toEqual({ op: 'yosef', size: 2 })
    expect(a.steps[8]!.set).toEqual({ op: 'rava', look: false })
    expect(a.steps[1]!.set).toBeUndefined()
  })

  it('runs a step in the machine from the map', () => {
    const a = generated()
    render(
      <I18nProvider>
        <AnatomyPanel
          anatomy={a}
          sugya={sugyaOf(a)}
          step={8}
          onStep={() => undefined}
          onShowInDaf={() => undefined}
        />
      </I18nProvider>,
    )
    expect(screen.getByText('מכונת החביצא')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /הפעל במכונה/ }))
    expect(document.getElementById('an-op-rava')).toBeChecked()
    expect(screen.getByText('בורא מיני מזונות', { selector: 'strong' })).toBeInTheDocument()
  })
})
