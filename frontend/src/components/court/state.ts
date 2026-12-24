import type { GameServer } from '@/stores/scores'
import { surfaceOf, type Surface } from '@/utils/surface'

export type Side = 1 | 2
export interface Pressure {
  type: 'BP' | 'SP' | 'MP'
  side: Side
}

/** What the court shows. All of it comes from the scoreboard: nothing here is made up. */
export interface CourtState {
  matchId: string
  surface: Surface
  /** False when the backend could not read the score. Between games it can, although there are no points. */
  readable: boolean
  points: [string, string] | null
  server: Side | null
  /** Side to serve from. The rules set it: an even point total is served from the deuce side. */
  box: 'deuce' | 'ad' | null
  pressure: Pressure | null
}

/** The court between matches. */
export const EMPTY_COURT: CourtState = { matchId: '', surface: 'hard', readable: true, points: null, server: null, box: null, pressure: null }

export const PRESSURE_LABEL = { BP: 'Break point', SP: 'Set point', MP: 'Match point' } as const

/** Same rules as `_point_label` in the backend (game_log_service.py). */
export function pressureOf(match: GameServer): Pressure | null {
  const live = match.live_state
  const points = live?.current_points_numeric
  if (!live || !points || points[0] === points[1]) return null
  const leader = points[0] > points[1] ? 0 : 1
  const ahead = points[leader]
  const behind = points[1 - leader]
  const gamePoint = live.is_tiebreak ? ahead >= 6 : ahead === 4 || (ahead === 3 && behind < 3)
  if (!gamePoint) return null

  const side = (leader + 1) as Side
  const games = live.current_set_games[leader] + 1
  const winsSet = live.is_tiebreak || (games >= live.games_per_set && games - live.current_set_games[1 - leader] >= 2)
  if (winsSet) return { type: live.sets_won[leader] + 1 >= Math.max(1, match.game_info?.nb_set ?? 1) ? 'MP' : 'SP', side }
  return live.server && live.server !== side ? { type: 'BP', side } : null
}

export function courtState(match: GameServer): CourtState {
  const live = match.live_state
  const points = live?.current_points_numeric
  return {
    matchId: match.match_id,
    surface: surfaceOf(match),
    readable: !!live,
    points: live?.current_points ? [pointText(live.current_points[0]), pointText(live.current_points[1])] : null,
    server: (live?.server as Side) ?? null,
    box: live?.server && points ? ((points[0] + points[1]) % 2 ? 'ad' : 'deuce') : null,
    pressure: pressureOf(match),
  }
}

// The game sends AD, Ad, A or AV depending on the host's language.
const pointText = (point: string) => (point === '00' ? '0' : /^a/i.test(point) ? 'AD' : point)

const WEIGHT = { MP: 3, SP: 2, BP: 1 }

/** The match with the most at stake; on a tie, the first in the list. */
export function mostTense(matches: GameServer[]): GameServer | undefined {
  const weight = (match: GameServer) => {
    const pressure = pressureOf(match)
    return pressure ? WEIGHT[pressure.type] : 0
  }
  return matches.reduce<GameServer | undefined>((best, match) => (!best || weight(match) > weight(best) ? match : best), undefined)
}

/** Name of each side. A doubles room only names the host's team. */
export function sideNames(match: GameServer): [string, string] {
  const name = match.match_name || ''
  for (const separator of [' vs ', ' - ']) {
    if (!name.includes(separator)) continue
    const [first, second] = name.split(separator)
    return [first.trim().replaceAll('/', ' / '), second.trim().replaceAll('/', ' / ')]
  }
  return [name, name.includes(' & ') ? 'Opponents' : '']
}

export type PointEvent = 'point' | 'game' | 'set' | 'match'

/** Who won the last point, from two scoreboards in a row. Null when they do not say: points were missed, or nothing moved. */
export function lastPoint(before: GameServer, now: GameServer): { winner: Side | null; event: PointEvent } | null {
  const a = before.live_state
  const b = now.live_state
  if (!a || !b || before.match_id !== now.match_id) return null
  const gained = (x: [number, number], y: [number, number]): Side | null => (y[0] > x[0] === y[1] > x[1] ? null : y[0] > x[0] ? 1 : 2)
  const set = gained(a.sets_won, b.sets_won)
  if (set) return { winner: set, event: b.sets_won[set - 1] >= Math.max(1, now.game_info?.nb_set ?? 1) ? 'match' : 'set' }
  const game = gained(a.current_set_games, b.current_set_games)
  if (game) return { winner: game, event: 'game' }
  if (b.current_set_games.some((n, i) => n > a.current_set_games[i])) return { winner: null, event: 'game' } // both won one
  const [p, q] = [a.current_points_numeric, b.current_points_numeric]
  if (!p || !q || (p[0] === q[0] && p[1] === q[1])) return null
  // From advantage back to deuce: the point is for the one who was behind.
  if (p[0] + p[1] === 7 && q[0] === 3 && q[1] === 3) return { winner: p[0] === 4 ? 2 : 1, event: 'point' }
  const [up1, up2] = [q[0] - p[0], q[1] - p[1]]
  return { winner: up1 > 0 && up2 <= 0 ? 1 : up2 > 0 && up1 <= 0 ? 2 : null, event: 'point' }
}
