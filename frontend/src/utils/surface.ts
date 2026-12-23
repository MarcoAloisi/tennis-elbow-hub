import tournaments from '@/data/tournaments.json'

export type Surface = 'hard' | 'clay' | 'grass' | 'indoor' | 'unknown'

const { keywords, grandSlams, masters1000, atp500, atp250, atpFinals, challengers } = tournaments
const TOURNAMENTS = Object.entries({ ...grandSlams, ...masters1000, ...atp500, ...atp250, ...atpFinals, ...challengers })

/** The tournament list first, then keywords. One answer for the card chip and the court. */
export function surfaceOf(server: { surface_name?: string; surface_display?: string }): Surface {
  const name = (server.surface_name || '').toLowerCase()
  const match =
    TOURNAMENTS.find(([tour]) => name.includes(tour.toLowerCase()))?.[1] ??
    Object.entries(keywords).find(([, words]) => words.some((word) => name.includes(word.toLowerCase())))?.[0]
  // The backend files unlisted tournaments under hard court. It passes through
  // any other name it cannot identify.
  return (match as Surface) ?? (server.surface_display === 'Hard Court' ? 'hard' : 'unknown')
}
