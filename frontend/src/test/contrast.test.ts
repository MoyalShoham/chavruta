import { describe, expect, it } from 'vitest'
import { repoFile } from './repo'

/* The stylesheets' own colors, read from them: what a reader has to read keeps the 4.5:1 of WCAG AA. */

const plain = ['index', 'door', 'daily']
  .map((name) => repoFile(`frontend/src/${name}.css`))
  .join('')
  .replace(/\/\*[\s\S]*?\*\//g, '')

/** the declarations of the rules with exactly this selector: a later one adds to an earlier one */
function rule(selector: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [, selectors, body] of plain.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    if (!selectors!.split(',').some((x) => x.trim().replace(/\s+/g, ' ') === selector)) continue
    for (const line of body!.split(';')) {
      const at = line.indexOf(':')
      if (at > 0) out[line.slice(0, at).trim()] = line.slice(at + 1).trim()
    }
  }
  expect(Object.keys(out), selector).not.toEqual([])
  return out
}

/** dark is written twice, for a device that asks for it and for whoever chose it */
const chosen = rule(":root[data-theme='dark']")

const themes = { light: rule(':root'), dark: chosen }

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(tokens: Record<string, string>, text: string, background: string): number {
  const color = (value: string) => {
    const hex = tokens[/^var\((--[\w-]+)\)$/.exec(value)?.[1] ?? '']
    expect(hex, value).toMatch(/^#[0-9a-f]{6}$/)
    return luminance(hex!)
  }
  const [low, high] = [color(text), color(background)].sort((a, b) => a - b) as [number, number]
  return (high + 0.05) / (low + 0.05)
}

it('is as dark by choice as on a device that is dark', () => {
  expect(rule(":root:not([data-theme='light'])")).toEqual(chosen)
})

/** what words stand on: everything a rule gives as a background, but for the solid colors, whose words
 * have a color of their own, and lines and dots */
const SURFACES = ['bg', 'bg-tint', 'surface', 'surface-2', 'surface-sunk']
  .concat(['accent-soft', 'gold-soft', 'warn-soft', 'danger-soft', 'success-soft'])
  .map((name) => `--${name}`)
const NO_WORDS = ['--border', '--border-strong', '--move', '--scrim']
const OWN_WORDS = ['--accent', '--accent-hover', '--gold', '--an-a', '--an-b', '--danger']

it('knows every background of the stylesheets', () => {
  const used = [...plain.matchAll(/background(?:-color)?:\s*var\((--[\w-]+)\)/g)].map((m) => m[1]!)
  const known = [...SURFACES, ...NO_WORDS, ...OWN_WORDS]
  expect(used.filter((x) => !known.includes(x))).toEqual([])
})

describe.each(Object.entries(themes))('in the %s theme', (_, tokens) => {
  it.each(SURFACES)(
    'quiet words can be read on %s, and are still quieter than the others',
    (on) => {
      const color = rule('.muted').color!
      expect(color).toBe('var(--ink-3)')
      expect(contrast(tokens, color, `var(${on})`)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(tokens, 'var(--ink-2)', `var(${on})`)).toBeGreaterThan(
        1.2 * contrast(tokens, color, `var(${on})`),
      )
    },
  )

  it('the count on a type of move that was chosen has the ink of its words', () => {
    // its background is tinted with the color of the move, where quiet words would be too faint
    expect(rule(".an-move[aria-pressed='true'] .an-move-n").color).toBe('inherit')
    expect(rule(".an-move[aria-pressed='true']").color).toBe('var(--ink)')
  })

  it('the button that deletes for good can be read', () => {
    const { color, background } = rule('.btn.danger')
    expect(contrast(tokens, color!, background!)).toBeGreaterThanOrEqual(4.5)
  })

  it('the line that says an explanation is not a source can be read', () => {
    const color = rule('.explained .muted').color!
    expect(contrast(tokens, color, rule('.explained').background!)).toBeGreaterThanOrEqual(4.5)
  })

  it('a step that steps back for the chosen type can still be read, since it can be opened', () => {
    const faded = rule('.an-node.an-faded')
    expect(faded.opacity).toBeUndefined()
    for (const color of [faded.color!, rule('.an-flow .an-node.an-faded .an-k b').color!])
      expect(contrast(tokens, color, faded.background!)).toBeGreaterThanOrEqual(4.5)
  })

  it('where the words of a review card come from can be read', () => {
    const color = rule('.flashcard .muted').color!
    expect(rule('.step-card-form .muted').color).toBe(color)
    expect(contrast(tokens, color, 'var(--surface)')).toBeGreaterThanOrEqual(4.5)
  })

  it('what is hidden until signing in again, and why, can be read', () => {
    const color = rule('.signed-out .empty').color!
    expect(contrast(tokens, color, 'var(--bg)')).toBeGreaterThanOrEqual(4.5)
  })
})
