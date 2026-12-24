import { describe, expect, it } from 'vitest'
import css from '../index.css?raw'

/* The stylesheet's own colors, read from it: what a reader has to read keeps the 4.5:1 of WCAG AA. */

const plain = css.replace(/\/\*[\s\S]*?\*\//g, '')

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

const themes = { light: rule(':root'), dark: rule(":root[data-theme='dark']") }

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

describe.each(Object.entries(themes))('in the %s theme', (_, tokens) => {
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
})
