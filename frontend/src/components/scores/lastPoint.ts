export interface Score {
  sets: { p1: number; p2: number }[]
  points: { p1: string; p2: string }
}

// The feed writes the advantage as AD, A or AV, depending on the host's language.
const worth = (point: string) => (Number.isNaN(Number(point)) ? 50 : Number(point))

/** The number that went up between two scores: a player's points, or their games in the set being played. Null when it cannot be told. */
export function lastPoint(before: Score, now: Score): { side: 1 | 2; at: 'points' | 'games' } | null {
  if (before.sets.length !== now.sets.length) return null
  const was = before.sets.at(-1)
  const is = now.sets.at(-1)
  if (was && is) {
    if (is.p1 > was.p1) return { side: 1, at: 'games' }
    if (is.p2 > was.p2) return { side: 2, at: 'games' }
  }

  const p1 = worth(now.points.p1) - worth(before.points.p1)
  const p2 = worth(now.points.p2) - worth(before.points.p2)
  // From advantage back to deuce only the loser's number changes. When both drop, the game is over.
  if (p1 > Math.max(p2, 0) || (p1 === 0 && p2 === -10 && now.points.p2 === '40')) return { side: 1, at: 'points' }
  if (p2 > Math.max(p1, 0) || (p2 === 0 && p1 === -10 && now.points.p1 === '40')) return { side: 2, at: 'points' }
  return null
}
