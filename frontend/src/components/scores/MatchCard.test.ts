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

test('names a surface it cannot identify instead of calling it hard', async () => {
  const unknown = await render({ surface_name: 'NewLineSynthetic', surface_display: 'NewLineSynthetic' })
  expect(unknown).toMatch(/surface-unknown.*<\/i>NewLineSynthetic</)

  const cement = await render({ surface_name: 'BlueGreenCement', surface_display: 'Hard Court' })
  expect(cement).toMatch(/surface-hard.*<\/i>Hard</)
  // The backend files tournaments it does not list under hard court.
  const unlisted = await render({ surface_name: '0300 Atlantis Open', surface_display: 'Hard Court' })
  expect(unlisted).toMatch(/surface-hard.*<\/i>Hard</)
})
