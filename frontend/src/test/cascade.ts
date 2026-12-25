import { repoFile } from './repo'

/*
 * What the app's stylesheets say of an element on a screen of some width. The tests' browser draws
 * nothing and has no width, so the rules are read here as a browser does: those that match, the most
 * specific one, and of two equal ones the later.
 */

interface Rule {
  selector: string
  weight: number
  /** the widest screen it is for */
  upTo: number
  says: Record<string, string>
}

/** what stands before each block and what is in it; blocks inside blocks stay as they are */
function blocks(css: string): [string, string][] {
  const out: [string, string][] = []
  let from = 0
  for (let open = css.indexOf('{'); open !== -1; open = css.indexOf('{', from)) {
    let end = open + 1
    for (let depth = 1; depth; end++) depth += css[end] === '{' ? 1 : css[end] === '}' ? -1 : 0
    out.push([css.slice(from, open).trim(), css.slice(open + 1, end - 1)])
    from = end
  }
  return out
}

const count = (s: string, what: RegExp) => s.match(what)?.length ?? 0

/** ids, then classes, attributes and states, then the names of elements */
function weigh(selector: string): number {
  const s = selector.replace(/:(?:not|is|has)\(/g, ' ').replace(/\)/g, ' ')
  const attributes = count(s, /\[[^\]]*\]/g)
  const rest = s.replace(/\[[^\]]*\]/g, '')
  const states = count(rest, /(?<!:):[a-z-]+/g)
  const names = count(rest.replace(/::?[a-z-]+/g, ''), /(?:^|[\s>+~])[a-z][a-z0-9]*/g)
  return count(rest, /#/g) * 1e4 + (attributes + states + count(rest, /\./g)) * 100 + names
}

function read(css: string, upTo = Infinity): Rule[] {
  return blocks(css).flatMap(([before, inside]) => {
    const width = /^@media \(max-width: (\d+)px\)$/.exec(before)
    if (width) return read(inside, Math.min(upTo, Number(width[1])))
    if (before.startsWith('@')) return [] // dark, less motion, a mouse; and what is no rule
    const says = Object.fromEntries(
      inside.split(';').flatMap((line) => {
        const at = line.indexOf(':')
        return at > 0 ? [[line.slice(0, at).trim(), line.slice(at + 1).trim()]] : []
      }),
    )
    return before.split(/,(?![^(]*\))/).map((x) => {
      const selector = x.trim().replace(/\s+/g, ' ')
      return { selector, weight: weigh(selector), upTo, says }
    })
  })
}

/** in the order in which main.tsx loads them */
const RULES = read(
  ['index', 'door', 'daily']
    .map((name) => repoFile(`frontend/src/${name}.css`))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, ''),
)

/** What an element is given for a property, by any of its names; undefined if nothing is said. */
export function given(el: Element, names: string[], width: number): string | undefined {
  let best: Rule | undefined
  for (const rule of RULES) {
    if (width > rule.upTo || !names.some((x) => x in rule.says)) continue
    if (rule.selector.includes('::') || !el.matches(rule.selector)) continue
    if (!best || rule.weight >= best.weight) best = rule
  }
  const said = Object.entries(best?.says ?? {}).filter(([x]) => names.includes(x))
  return said.at(-1)?.[1]
}

/** A length of the stylesheets in pixels: "max(16px, calc(var(--fs-md) * var(--read)))" -> 16. */
export function px(value: string, width: number): number {
  const plain = value.replace(/var\((--[\w-]+)\)/g, (_, name: string) => {
    const token = given(document.documentElement, [name], width)
    if (token === undefined) throw new Error(`no token ${name}`)
    return token
  })
  const larger = /^max\((.+?), (.+)\)$/.exec(plain)
  if (larger) return Math.max(px(larger[1]!, width), px(larger[2]!, width))
  const product = /^calc\((.+) \* (.+)\)$/.exec(plain)
  if (product) return px(product[1]!, width) * px(product[2]!, width)
  if (!/^[\d.]+(px)?$/.test(plain)) throw new Error(`not a length: ${value}`)
  return Number.parseFloat(plain)
}

/** The size of an element's letters: its own, or that of what it is in. */
export function fontSize(el: Element, width: number): number {
  const own = given(el, ['font', 'font-size'], width)
  if (own !== undefined && own !== 'inherit') return px(own, width)
  return el.parentElement ? fontSize(el.parentElement, width) : 16
}
