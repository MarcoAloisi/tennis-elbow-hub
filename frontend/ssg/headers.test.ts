import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const lines = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8').split(/\r?\n/)

test('the CSP blocks inline scripts and eval, and fits the Cloudflare Pages line limit', () => {
  const csp = lines.find((line) => line.trim().startsWith('Content-Security-Policy:'))!
  const directives = csp.split(';').map((directive) => directive.trim())
  const scripts = directives.filter((directive) => directive.startsWith('script-src'))
  expect(scripts).toHaveLength(1)
  expect(scripts[0]).not.toMatch(/unsafe|data:|blob:|\*/)
  expect(Math.max(...lines.map((line) => line.length))).toBeLessThanOrEqual(2000)
})
