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
