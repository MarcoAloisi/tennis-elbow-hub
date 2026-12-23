import { apiUrl } from '@/config/api'
import type { ResultEntry } from '@/composables/useResults'
import type { GameServer } from '@/stores/scores'

export interface LoggedGame {
  set_number: number
  p1_games: number
  p2_games: number
  winner: 1 | 2
  server: 1 | 2 | null
  is_tiebreak: boolean
  /** e.g. ['15-0', '30-15 BP'] */
  points: string[] | null
}

export interface Replay {
  result: ResultEntry
  /** One scoreboard per point. The last one is the final score. */
  frames: GameServer[]
  /** Where the deciding set starts. */
  start: number
}

const MOD_NAMES: Record<string, string> = { xkt: 'XKT', wtsl: 'WTSL', vanilla: 'Vanilla' }

const POINT: Record<string, number> = { '0': 0, '00': 0, '15': 1, '30': 2, '40': 3 }

function pointValues(first: string, second: string, isTiebreak: boolean): [number, number] {
  if (isTiebreak) return [Number(first), Number(second)]
  if (/^a/i.test(first)) return [4, 3]
  if (/^a/i.test(second)) return [3, 4]
  return [POINT[first] ?? 0, POINT[second] ?? 0]
}

/** The point log of a finished match, as the scoreboards the live feed would have sent. */
export function replayFrames(result: ResultEntry, games: LoggedGame[]): GameServer[] {
  const gameInfo = { nb_set: 1, games_per_set: 6, mode_display: 'Singles', sets_display: '' }
  const base = {
    match_id: `replay_${result.match_id}`,
    match_name: result.match_name,
    elo: result.p1_elo ?? 0,
    other_elo: result.p2_elo ?? 0,
    surface_name: result.surface ?? '',
    surface_display: result.surface ?? '',
    tournament_display: MOD_NAMES[result.mod ?? ''] ?? '', // results do not keep the tournament
    mod: result.mod ?? '',
    score: '',
    is_started: true,
    win_probability: null,
    game_info: gameInfo,
  }
  const frames: GameServer[] = []
  const sets: [number, number][] = []
  const won: [number, number] = [0, 0]

  function add(points: [string, string] | null, game: LoggedGame | null) {
    const live_state = {
      sets: sets.map(([a, b]) => [String(a), String(b)]),
      sets_won: [...won],
      current_set_games: game ? [...sets[sets.length - 1]] : [0, 0],
      current_points: points,
      current_points_numeric: points && pointValues(points[0], points[1], !!game?.is_tiebreak),
      server: game?.server ?? null,
      is_tiebreak: !!game?.is_tiebreak,
      games_per_set: 6,
    }
    frames.push({ ...base, live_state } as unknown as GameServer)
  }

  games.forEach((game, i) => {
    if (sets.length < game.set_number) sets.push([0, 0])
    add(['0', '0'], game)
    for (const point of game.points ?? []) add(point.split(' ')[0].split('-') as [string, string], game)
    sets[sets.length - 1] = [game.p1_games, game.p2_games]
    if (games[i + 1]?.set_number !== game.set_number) won[game.winner - 1]++
  })
  add(null, null)
  // The log keeps who won each game, not the format: the winner's sets are the sets needed.
  gameInfo.nb_set = Math.max(...won)
  return frames
}

/** The last finished singles match that has a point log. */
export async function lastReplay(): Promise<Replay | null> {
  for (const daysAgo of [0, 1]) {
    const date = new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10)
    const response = await fetch(apiUrl(`/api/scores/results?date=${date}&page_size=50`))
    if (!response.ok) continue
    const results = ((await response.json()).results as ResultEntry[])
      .filter((r) => r.match_name.includes(' vs ') && !r.match_name.includes('[.'))
      .slice(0, 4)
    for (const result of results) {
      const log = await fetch(apiUrl(`/api/scores/${result.match_id}/games`))
      const games: LoggedGame[] = log.ok ? await log.json() : []
      if (games.length < 4) continue
      const frames = replayFrames(result, games)
      const lastSet = Math.max(...games.map((g) => g.set_number))
      return { result, frames, start: frames.findIndex((f) => f.live_state!.sets.length === lastSet) }
    }
  }
  return null
}
