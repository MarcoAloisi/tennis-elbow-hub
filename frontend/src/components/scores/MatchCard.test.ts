// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { createPinia } from 'pinia'
import { createApp, createSSRApp, h, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import MatchCard from './MatchCard.vue'
import { lastPoint } from './lastPoint'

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

test('says how fast the exact court is, and nothing when it is not known', async () => {
  const court = (court_pace: number | null) => render({ surface_name: '0061 Queens ATP 500', surface_display: 'Grass Court', court_pace })
  expect(await court(20.5)).toContain('· Slow<')
  expect(await court(30)).toContain('· Medium<')
  expect(await court(45)).toContain('· Fast<')
  expect(await court(null)).not.toContain('court pace')
})

test('shows two win probabilities that add up to 100', async () => {
  const labels = async (p1: number) => [...(await render({ win_probability: { p1, p2: 1 - p1 } })).matchAll(/win-probability-label"[^>]*>(\d+)%/g)].map((m) => Number(m[1]))
  expect(await labels(0.985)).toEqual([99, 1])
  expect(await labels(0.5)).toEqual([50, 50])
  expect(await labels(1)).toEqual([100, 0])
})

test('finds the number that just went up', () => {
  const score = (games: [number, number], p1: string, p2: string) => ({ sets: [{ p1: 6, p2: 4 }, { p1: games[0], p2: games[1] }], points: { p1, p2 } })
  expect(lastPoint(score([2, 1], '15', '30'), score([2, 1], '15', '40'))).toEqual({ side: 2, at: 'points' })
  expect(lastPoint(score([2, 1], '40', '30'), score([3, 1], '00', '00'))).toEqual({ side: 1, at: 'games' })
  // Back to deuce: the point went to the player whose number did not move.
  expect(lastPoint(score([2, 1], 'AD', '40'), score([2, 1], '40', '40'))).toEqual({ side: 2, at: 'points' })
  expect(lastPoint(score([2, 1], '15', '30'), score([2, 1], '15', '30'))).toBeNull()
  // Between games the points go away before the games change.
  expect(lastPoint(score([2, 1], '40', '30'), score([2, 1], '', ''))).toBeNull()
  // A new set starts at 0-0.
  expect(lastPoint({ sets: [{ p1: 5, p2: 4 }], points: { p1: '40', p2: '0' } }, { sets: [{ p1: 6, p2: 4 }, { p1: 0, p2: 0 }], points: { p1: '0', p2: '0' } })).toBeNull()
})

test('does not leave the highlight on the zero when the game ends at once', async () => {
  const match = (current_points: [string, string]) => ({
    match_name: 'A vs B', is_started: true, surface_name: '', surface_display: '', tags_parsed: {}, game_info: { nb_set: 3 },
    live_state: { sets: [[2, 3]], sets_won: [0, 0], current_points, server: 1 },
  })
  const server = ref(match(['30', '0']))
  const host = document.createElement('div')
  const app = createApp(() => h(MatchCard, { server: server.value }))
  app.use(createPinia()).mount(host)
  const lit = () => [...host.querySelectorAll('.just-scored')].map((e) => e.textContent)

  server.value = match(['40', '0'])
  await nextTick()
  expect(lit()).toEqual(['40'])
  // The points go back to zero before the games change.
  server.value = match(['0', '0'])
  await nextTick()
  expect(lit()).toEqual([])
  app.unmount()
})
