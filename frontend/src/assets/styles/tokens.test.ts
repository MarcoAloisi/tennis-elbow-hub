import { readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { expect, it } from 'vitest'

// The design standard, enforced: sizes, spaces, corners and fonts come from variables.css.
// Allowed as literals: 0, 1px and 2px (hairlines and optical nudges), auto, inherit, and 50% for circles.
const SCALED = /^(font-size|font-weight|font-family|letter-spacing|line-height|border(-\w+)*-radius|(row-|column-)?gap|(padding|margin)(-\w+)*)$/
const LENGTH = /-?[\d.]+(?:[a-z]+|%)/g

// Heights tied to the screen turn into empty space on a tall one. Each of these has a reason to.
const SCREEN_HEIGHTS: Record<string, string> = {
    'App.vue .app-container': 'the footer stays at the bottom of a short page',
    'base.css body': 'the same',
    'auth.css .auth-page': 'a lone card in the middle of the screen',
    'PendingApprovalView.vue .pending-page': 'the same',
    'OutfitGalleryView.vue .gallery-view': 'the footer does not jump when the outfits arrive',
    'WTSLTourLogsView.vue .tour-logs-view': 'the same, with the logs',
    'LiveScoresView.vue .matches-placeholder': 'the same, with the matches',
    'CourtAssembly.vue .court-assembly': 'the court fills the screen while it builds itself',
}

// A card is what has the card corner (12px). It has two paddings: card or row, and panel. These are not cards.
const NOT_CARDS: Record<string, string> = {
    'KofiWidget.vue .kofi-widget': 'a floating button',
    'nav.css .nav-panel': 'a menu: its items have the padding',
    'MatchCard.vue .match-card': 'live tab, kept as it is',
    'MatchCard.vue .h2h-modal': 'live tab, kept as it is',
    'MonthlyOverview.vue .overview-card': 'live tab, kept as it is',
    'LiveScoresView.vue .signup-prompt-card': 'live tab, kept as it is',
}

function problems(source: string, isVue: boolean, defined: Set<string>, file = ''): string[] {
    const css = (isVue ? [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n') : source)
        .replace(/\/\*[\s\S]*?\*\//g, '')
    const inline = isVue ? [...source.matchAll(/\sstyle="([^"]*)"/g)].map((m) => `${m[1]};`).join('\n') : ''
    const found: string[] = []
    for (const [, prop, value] of `${css}\n${inline}`.matchAll(/([\w-]+)\s*:\s*([^;{}]+)[;}]/g)) {
        if (!SCALED.test(prop)) continue
        const literal = value.replace(/var\([^()]*\)/g, '')
        const bad = prop === 'font-family' ? !/^\s*(inherit|$)/.test(literal)
            : prop === 'font-weight' ? /\d|bold/.test(literal)
            : prop === 'line-height' ? /[\d.]/.test(literal.replace(/^\s*[01]\s*$/, ''))
            : (literal.match(LENGTH) ?? []).some((l) => !/^-?[12]px$/.test(l) && !(l === '50%' && prop.endsWith('radius')))
        if (bad) found.push(`${prop}: ${value.trim()}`)
    }

    const rules = [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)].map(([, selector, body]) => [selector.trim().replace(/\s+/g, ' '), body])
    const cards = new Set(rules.filter(([, body]) => /border-radius:\s*var\(--radius-lg\)/.test(body)).map(([selector]) => selector))
    for (const [selector, body] of rules) {
        const place = `${file} ${selector}`
        const height = body.match(/(?:^|[\s;])(?:min-)?height:\s*([^;]*\d[sld]?vh[^;]*)/)
        if (height && !(place in SCREEN_HEIGHTS)) found.push(`${selector} height: ${height[1]}`)
        const padding = cards.has(selector) && !(place in NOT_CARDS) && body.match(/(?:^|[\s;])padding:\s*([^;]+)/)
        if (padding && !/^(0|var\(--pad-(card|panel)\))$/.test(padding[1].trim())) found.push(`${selector} padding: ${padding[1]}`)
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
    const report = files.flatMap((f) => problems(readFileSync(f, 'utf8'), f.endsWith('.vue'), defined, basename(f)).map((p) => `${f} → ${p}`))
    expect(report).toEqual([])
})

it('catches off-scale values', () => {
    const css = '.a{font-size: 13px; padding: var(--space-2) 10px; border-radius: 6px; font-weight: 800; color: var(--nope)}'
    expect(problems(css, false, new Set(['--space-2']))).toHaveLength(5)
    expect(problems('.a{padding: 2px var(--space-2); margin: 0 auto; line-height: 1}', false, new Set(['--space-2']))).toEqual([])

    // What used to slip through: screen units, percentages, inline styles, empty height and a third card padding.
    const none = new Set<string>()
    expect(problems('.a{padding-bottom: 20svh}', false, none)).toHaveLength(1)
    expect(problems('.a{padding-top: 100%; border-radius: 50%}', false, none)).toHaveLength(1)
    expect(problems('<template><p style="margin-top: 20px"></p></template>', true, none)).toHaveLength(1)
    expect(problems('@media (min-width: 1025px) { .a li { min-height: 24svh; } }', false, none)).toHaveLength(1)
    expect(problems('.a{border-radius: var(--radius-lg); padding: var(--space-3)}', false, new Set(['--radius-lg', '--space-3']))).toHaveLength(1)
    expect(problems('.a{border-radius: var(--radius-lg); padding: var(--pad-card); max-height: 80vh}', false, new Set(['--radius-lg', '--pad-card']))).toEqual([])
})

it('keeps the scale short', () => {
    const steps = [...readFileSync('src/assets/styles/variables.css', 'utf8').matchAll(/--space-\d+:\s*([\d.]+)rem/g)].map((m) => Number(m[1]) * 16)
    expect(steps).toEqual([4, 8, 12, 16, 24, 48])
})
