import { afterEach, expect, test, vi } from 'vitest'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import MatchCard from './MatchCard.vue'

const render = (server: Record<string, unknown>) =>
  renderToString(createSSRApp(MatchCard, { server: { match_name: 'A vs B', is_started: true, ...server } }))

afterEach(() => {
  vi.useRealTimers()
})

test('shows how long a match has run, although the feed sends creation_time_ms in seconds', async () => {
  const creation_time_ms = 1798022299
  vi.setSystemTime((creation_time_ms + 75 * 60) * 1000)
  expect(await render({ creation_time_ms })).toContain('>1h 15m<')
})
