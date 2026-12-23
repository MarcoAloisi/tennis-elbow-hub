import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

// The design standard, enforced: sizes, spaces, corners and fonts come from variables.css.
// Allowed as literals: 0, 1px and 2px (hairlines and optical nudges), %, auto, inherit, 50%.
const SCALED = /^(font-size|font-weight|font-family|letter-spacing|line-height|border(-\w+)*-radius|(row-|column-)?gap|(padding|margin)(-\w+)*)$/

function problems(source: string, isVue: boolean, defined: Set<string>): string[] {
    const css = (isVue ? [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n') : source)
        .replace(/\/\*[\s\S]*?\*\//g, '')
    const found: string[] = []
    for (const [, prop, value] of css.matchAll(/([\w-]+)\s*:\s*([^;{}]+)[;}]/g)) {
        if (!SCALED.test(prop)) continue
        const literal = value.replace(/var\([^()]*\)/g, '')
        const lengths = literal.match(/-?[\d.]+(px|rem|em)\b/g) ?? []
        const bad = prop === 'font-family' ? !/^\s*(inherit|$)/.test(literal)
            : prop === 'font-weight' ? /\d|bold/.test(literal)
            : prop === 'line-height' ? /[\d.]/.test(literal.replace(/^\s*[01]\s*$/, ''))
            : lengths.some((l) => !/^-?[12]px$/.test(l))
        if (bad) found.push(`${prop}: ${value.trim()}`)
    }
    for (const [, name] of source.matchAll(/var\(\s*(--[\w-]+)/g)) if (!defined.has(name)) found.push(`undefined ${name}`)
    if (source.includes('data-theme')) found.push('data-theme (there is only the dark theme)')
    return found
}

const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(vue|css)$/.test(f) && !f.endsWith('variables.css'))
    .map((f) => join('src', f))
const defined = new Set(
    [...files, 'src/assets/styles/variables.css']
        .flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/(--[a-zA-Z][\w-]*)['"]?\s*:/g)].map((m) => m[1])),
)

it('uses only the design tokens', () => {
    const report = files.flatMap((f) => problems(readFileSync(f, 'utf8'), f.endsWith('.vue'), defined).map((p) => `${f} → ${p}`))
    expect(report).toEqual([])
})

it('catches off-scale values', () => {
    const css = '.a{font-size: 13px; padding: var(--space-2) 10px; border-radius: 6px; font-weight: 800; color: var(--nope)}'
    expect(problems(css, false, new Set(['--space-2']))).toHaveLength(5)
    expect(problems('.a{padding: 2px var(--space-2); margin: 0 auto; line-height: 1}', false, new Set(['--space-2']))).toEqual([])
})
