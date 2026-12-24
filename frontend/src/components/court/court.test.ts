import { createPinia, setActivePinia } from 'pinia'
import { PerspectiveCamera } from 'three'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { effectScope, nextTick, type EffectScope } from 'vue'
import { useScoresStore, type GameServer } from '@/stores/scores'
import { createPlayers } from './players'
import { courtState, lastPoint, mostTense, pressureOf, sideNames } from './state'
import { replayFrames, type LoggedGame } from './replay'
import { useFeaturedMatch } from './useFeaturedMatch'

interface Score {
  points?: [string, string]
  values?: [number, number] | null
  games?: [number, number]
  sets?: [number, number]
  server?: 1 | 2
  tiebreak?: boolean
}

function match({ points = ['0', '0'], values = [0, 0], games = [0, 0], sets = [0, 0], server = 1, tiebreak = false }: Score = {}, over = {}) {
  return {
    match_id: 'm', match_name: 'Ann vs Bea', surface_name: 'Clay', surface_display: 'Clay Court', is_started: true, game_info: { nb_set: 2 },
    live_state: { sets: [], sets_won: sets, current_set_games: games, current_points: points, current_points_numeric: values, server, is_tiebreak: tiebreak, games_per_set: 6 },
    ...over,
  } as unknown as GameServer
}

test('finds break, set and match points for the right player', () => {
  const label = (score: Score) => { const p = pressureOf(match(score)); return p && `${p.type} ${p.side}` }
  expect(label({ values: [2, 3] })).toBe('BP 2')
  expect(label({ values: [3, 2] })).toBeNull() // the server's own game point
  expect(label({ values: [3, 3] })).toBeNull()
  expect(label({ values: [3, 4] })).toBe('BP 2')
  expect(label({ values: [3, 0], games: [5, 4] })).toBe('SP 1')
  expect(label({ values: [3, 0], games: [5, 5] })).toBeNull() // 6-5 does not win the set
  expect(label({ values: [3, 0], games: [5, 4], sets: [1, 0] })).toBe('MP 1')
  expect(label({ values: [5, 6], games: [6, 6], sets: [1, 1], tiebreak: true })).toBe('MP 2')
  expect(label({ values: [6, 6], games: [6, 6], tiebreak: true })).toBeNull()
})

test('serves from the side the rules set, and shows every spelling of advantage as AD', () => {
  expect(courtState(match({ values: [0, 0] })).box).toBe('deuce')
  expect(courtState(match({ values: [1, 0] })).box).toBe('ad')
  const advantage = courtState(match({ points: ['40', 'AV'], values: [3, 4] }))
  expect(advantage).toMatchObject({ points: ['40', 'AD'], box: 'ad', pressure: { type: 'BP', side: 2 } })
  expect(courtState(match({ points: ['00', '15'], values: [0, 1] })).points).toEqual(['0', '15'])
})

test('shows an unread score and an unknown surface as such', () => {
  const unread = courtState(match({}, { live_state: null, surface_name: 'NewLineSynthetic', surface_display: 'NewLineSynthetic' }))
  expect(unread).toMatchObject({ readable: false, points: null, server: null, box: null, pressure: null, surface: 'unknown' })
})

test('puts the match with the most at stake first', () => {
  const calm = match({}, { match_id: 'calm' })
  const setPoint = match({ values: [3, 0], games: [5, 4] }, { match_id: 'set' })
  const breakPoint = match({ values: [2, 3] }, { match_id: 'break' })
  expect(mostTense([calm, breakPoint, setPoint])?.match_id).toBe('set')
  expect(mostTense([calm])?.match_id).toBe('calm')
  expect(mostTense([])).toBeUndefined()
})

test('names both sides, also in doubles', () => {
  expect(sideNames(match())).toEqual(['Ann', 'Bea'])
  expect(sideNames(match({}, { match_name: 'Ann/Cat vs Bea/Dee' }))).toEqual(['Ann / Cat', 'Bea / Dee'])
  expect(sideNames(match({}, { match_name: 'Ann & Cat' }))).toEqual(['Ann & Cat', 'Opponents'])
})

const result = { match_id: 'm_1', match_name: 'Ann vs Bea', winner: 'Ann', score: '6-4 7-5', surface: 'Clay Court', mod: 'xkt', p1_elo: 1500, p2_elo: 1400 }
const game = (set_number: number, p1_games: number, p2_games: number, winner: 1 | 2, points: string[] | null = null): LoggedGame =>
  ({ set_number, p1_games, p2_games, winner, server: 1, is_tiebreak: false, points })

test('replays a point log as the scoreboards the feed would have sent', () => {
  const frames = replayFrames(result, [
    game(1, 5, 4, 1), game(1, 6, 4, 1), game(2, 5, 0, 1),
    game(2, 6, 0, 1, ['15-0', '30-0', '40-0 MP']),
  ])
  const states = frames.map((f) => f.live_state!)
  expect(states.at(-2)).toMatchObject({ sets_won: [1, 0], current_set_games: [5, 0], current_points: ['40', '0'], current_points_numeric: [3, 0] })
  expect(pressureOf(frames.at(-2)!)).toEqual({ type: 'MP', side: 1 })
  expect(states.at(-1)).toMatchObject({ sets: [['6', '4'], ['6', '0']], sets_won: [2, 0], current_points: null })
})

let scope: EffectScope
beforeEach(() => {
  scope = effectScope()
  setActivePinia(createPinia())
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})
afterEach(() => {
  scope.stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('keeps the visitor\'s pick until that match ends, then goes back to the tensest', async () => {
  const store = useScoresStore()
  const push = async (...servers: GameServer[]) => {
    store.updateFromWebSocket({ servers, timestamp: new Date().toISOString() })
    await nextTick()
  }
  const calm = match({}, { match_id: 'calm' })
  const tense = match({ values: [2, 3] }, { match_id: 'tense' })
  await push(calm, match({}, { match_id: 'tense' }))
  const featured = scope.run(() => useFeaturedMatch())!
  expect(featured.match.value?.match_id).toBe('calm')

  await push(calm, tense)
  expect(featured.match.value?.match_id).toBe('calm') // no jumping about: 20 s on court first
  vi.advanceTimersByTime(21_000)
  await push(calm, tense)
  expect(featured.match.value?.match_id).toBe('tense')

  featured.pick('calm')
  vi.advanceTimersByTime(60_000)
  await push(calm, tense)
  expect(featured.match.value?.match_id).toBe('calm')
  await push(tense)
  expect(featured.match.value?.match_id).toBe('tense')
})

test('tells who won the last point from two scores, and says so when it cannot', () => {
  const last = (before: Score, after: Score) => { const p = lastPoint(match(before), match(after)); return p && `${p.event} ${p.winner}` }
  expect(last({ values: [1, 1] }, { values: [1, 2] })).toBe('point 2')
  expect(last({ values: [4, 3] }, { values: [3, 3] })).toBe('point 2') // back to deuce
  expect(last({ values: [0, 0] }, { values: [1, 1] })).toBe('point null') // a point was missed
  expect(last({ values: [3, 2], games: [2, 1] }, { values: [0, 0], games: [3, 1] })).toBe('game 1')
  expect(last({ games: [2, 1] }, { games: [3, 2] })).toBe('game null') // one each: no way to know who won the last
  expect(last({ values: [2, 3], games: [4, 5] }, { sets: [0, 1] })).toBe('set 2')
  expect(last({ games: [5, 0], sets: [1, 0] }, { sets: [2, 0] })).toBe('match 1')
  expect(last({ values: [1, 1] }, { values: [1, 1] })).toBeNull()
  expect(lastPoint(match(), match({ values: [1, 0] }, { match_id: 'other' }))).toBeNull()
})

describe('the players', () => {
  const play = (first: Score, over = {}, doubles = false) => {
    let shown = 0
    const players = createPlayers({ light: '', lights: {}, output: '', camera: new PerspectiveCamera(), onPoint: () => { shown++ } })
    let now = match(first, over)
    players.enter(courtState(now), doubles)
    return {
      read: players.read,
      shown: () => shown,
      run(seconds: number, until = () => false) { for (let t = 0; t < seconds && !until(); t += 1 / 60) players.update(1 / 60) },
      score(score: Score) {
        const next = match(score, over)
        const point = lastPoint(now, next)!
        now = next
        players.next(courtState(next), point.winner, point.event)
      },
    }
  }

  test('serve from the right place, never end a point before the score, and the right one wins it', () => {
    const court = play({ server: 2 })
    const points: [Score, 1 | 2][] = [[{ values: [0, 1], server: 2 }, 2], [{ values: [1, 1], server: 2 }, 1], [{ values: [1, 2], server: 2 }, 2]]
    let deuce = true
    for (const [score, winner] of points) {
      court.run(12, () => court.read().phase === 'rally')
      expect(court.read()).toMatchObject({ phase: 'rally', server: 2, players: 2 })
      expect(court.read().serverZ! > 0).toBe(deuce)
      const before = court.shown()
      court.run(20)
      expect(court.read().phase).toBe('rally') // the feed has not moved: they keep playing
      expect(court.shown()).toBe(before)
      court.score(score)
      court.run(5, () => court.shown() > before)
      expect(court.shown()).toBe(before + 1)
      expect(court.read().moods.find((m) => m.kind !== 'lose')?.side).toBe(winner)
      deuce = !deuce
    }
  })

  test('show the score at once and celebrate nothing when a point was missed', () => {
    const court = play({})
    court.run(12, () => court.read().phase === 'rally')
    court.score({ values: [1, 1] })
    expect(court.shown()).toBe(1)
    court.run(5)
    expect(court.read().moods).toEqual([])
  })

  test('are four in doubles', () => {
    expect(play({}, {}, true).read().players).toBe(4)
  })
})
