export type Side = 1 | 2

export interface GameEntry {
  set_number: number
  game_number: number
  p1_games: number
  p2_games: number
  winner: Side
  server: Side | null
  is_tiebreak: boolean
  points: string[] | null
}

export interface LiveSet {
  setNumber: number
  score: [number, number]
}

export interface SetView {
  setNumber: number
  games: GameEntry[]
  score: [number, number]
  live: boolean
}

export function buildSets(games: GameEntry[], liveSet: LiveSet | null): SetView[] {
  const bySet = new Map<number, GameEntry[]>()
  for (const game of games) {
    const list = bySet.get(game.set_number)
    if (list) list.push(game)
    else bySet.set(game.set_number, [game])
  }
  if (liveSet && !bySet.has(liveSet.setNumber)) bySet.set(liveSet.setNumber, [])

  return [...bySet]
    .sort(([a], [b]) => a - b)
    .map(([setNumber, setGames]) => {
      const live = setNumber === liveSet?.setNumber
      const last = setGames[setGames.length - 1]
      const score: [number, number] =
        live && liveSet ? liveSet.score : [last.p1_games, last.p2_games]
      return { setNumber, games: setGames, score, live }
    })
}

export function isMatchOver(setsWon: [number, number], nbSet: number): boolean {
  return Math.max(...setsWon) >= Math.max(1, nbSet)
}

export function isBreak(game: GameEntry): boolean {
  return !game.is_tiebreak && game.server !== null && game.server !== game.winner
}

export const POINT_TAGS: Record<string, string> = {
  BP: 'Break point',
  SP: 'Set point',
  MP: 'Match point',
}

export function splitPoint(entry: string): { score: string; tags: string[] } {
  const [score, ...tags] = entry.split(' ')
  return { score, tags }
}

export interface PointStep {
  /** Null when points were missed: the log jumps and does not say who won them. */
  winner: Side | null
  /** The score after the point. The last one of a finished game is null: it wins the game. */
  score: [string, string] | null
  tags: string[]
}

const VALUE: Record<string, number> = { '0': 0, '00': 0, '15': 1, '30': 2, '40': 3 }
/** Points as the scoreboard writes them: the feed spells advantage in several ways. */
export const showPoint = (point: string) => (point === '00' ? '0' : /^a/i.test(point) ? 'AD' : point)

/** The points of a game, one by one, with who won each. */
export function pointSteps(points: string[], isTiebreak: boolean, winner: Side | null): PointStep[] {
  const value = (a: string, b: string): [number, number] =>
    isTiebreak ? [Number(a), Number(b)] : /^a/i.test(a) ? [4, 3] : /^a/i.test(b) ? [3, 4] : [VALUE[a] ?? 0, VALUE[b] ?? 0]
  let last: [number, number] = [0, 0]
  const steps: PointStep[] = points.map((entry) => {
    const { score, tags } = splitPoint(entry)
    const [a, b] = score.split('-')
    const now = value(a, b)
    const [up1, up2] = [now[0] - last[0], now[1] - last[1]]
    const deuceAgain = !isTiebreak && last[0] + last[1] === 7 && now[0] === 3 && now[1] === 3
    const by: Side | null = deuceAgain ? (last[0] === 4 ? 2 : 1) : up1 === 1 && up2 === 0 ? 1 : up2 === 1 && up1 === 0 ? 2 : null
    last = now
    return { winner: by, score: [showPoint(a), showPoint(b)], tags }
  })
  if (!winner) return steps
  const [mine, theirs] = winner === 1 ? last : [last[1], last[0]]
  const wins = isTiebreak ? mine >= 6 && mine > theirs : mine === 4 || (mine === 3 && theirs < 3)
  if (!wins) steps.push({ winner: null, score: null, tags: [] })
  steps.push({ winner, score: null, tags: [] })
  return steps
}

/** One game of the log, ready to show. The one being played has no winner yet. */
export interface LogGame {
  key: string
  set: number
  game: number
  steps: PointStep[]
  score: [number, number]
  server: Side | null
  winner: Side | null
  isTiebreak: boolean
  broke: boolean
}

/** What happened in a game, in words. */
export function gameResult(game: LogGame, names: [string, string]): string {
  if (!game.winner) return 'Current game'
  return `${names[game.winner - 1]} ${game.isTiebreak ? 'won the tiebreak' : game.broke ? 'broke serve' : 'held serve'}`
}

export interface LogStats {
  points: [number, number]
  /** Of the last ten points. */
  last: [number, number]
  /** Break points had, and games won on the other's serve. */
  chances: [number, number]
  breaks: [number, number]
}

/** Totals of the match, all counted from the log. */
export function logStats(games: LogGame[]): LogStats {
  const stats: LogStats = { points: [0, 0], last: [0, 0], chances: [0, 0], breaks: [0, 0] }
  const won = games.flatMap((g) => g.steps.map((s) => s.winner)).filter((w): w is Side => w !== null)
  for (const w of won) stats.points[w - 1]++
  for (const w of won.slice(-10)) stats.last[w - 1]++
  for (const g of games) {
    if (g.isTiebreak || !g.server) continue
    const receiver = g.server === 1 ? 1 : 0
    stats.chances[receiver] += g.steps.filter((s) => s.tags.includes('BP')).length
    if (g.broke) stats.breaks[receiver]++
  }
  return stats
}
