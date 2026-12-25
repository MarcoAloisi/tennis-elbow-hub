import type { ResultEntry } from '@/composables/useResults'
import { sideNames } from '@/components/court/state'
import type { GameServer } from '@/stores/scores'
import { surfaceLabel } from '@/utils/surface'

export interface BoardSide {
  name: string
  elo: number | null
  sets: string[]
  points: string
  serving: boolean
  winner: boolean
}
export interface BoardRow {
  id: string
  state: 'live' | 'waiting' | 'final'
  sides: [BoardSide, BoardSide]
  surface: string
  /** Doubles keep no point log. */
  hasLog: boolean
}

function liveRow(match: GameServer): BoardRow {
  const state = match.live_state
  const doubles = /doubles/i.test(match.game_info?.mode_display ?? '')
  const names = sideNames(match)
  const side = (i: 0 | 1): BoardSide => ({
    name: names[i],
    // Doubles rooms send a fixed placeholder as the second ELO.
    elo: doubles ? null : (i === 0 ? match.elo : match.other_elo) || null,
    sets: state?.sets.map((set) => set[i]) ?? [],
    points: state?.current_points?.[i] ?? '',
    serving: state?.server === i + 1,
    winner: false,
  })
  return { id: match.match_id, state: 'live', sides: [side(0), side(1)], surface: surfaceLabel(match), hasLog: false }
}

const noScore = { elo: null, sets: [], points: '', serving: false, winner: false }
function waitingRow(match: GameServer): BoardRow {
  return {
    id: match.match_id,
    state: 'waiting',
    sides: [{ ...noScore, name: sideNames(match)[0], elo: match.elo || null }, { ...noScore, name: 'Waiting for an opponent' }],
    surface: surfaceLabel(match),
    hasLog: false,
  }
}

function finishedRow(result: ResultEntry): BoardRow | null {
  const names = result.match_name.split(' vs ').map((name) => name.trim())
  const sets = [...(result.score ?? '').matchAll(/(\d+)\/(\d+)/g)]
  if (names.length !== 2 || !sets.length || result.match_name.includes('[.')) return null
  const side = (i: 0 | 1): BoardSide => ({
    name: names[i],
    elo: (i === 0 ? result.p1_elo : result.p2_elo) || null,
    sets: sets.map((set) => set[i + 1]),
    points: '',
    serving: false,
    winner: result.winner === names[i],
  })
  const surface = result.surface ? surfaceLabel({ surface_name: result.surface, surface_display: result.surface }) : ''
  return { id: result.match_id, state: 'final', sides: [side(0), side(1)], surface, hasLog: !result.match_name.includes('/') }
}

const MAX_WAITING = 2

/** Always the same number of rows: what is being played, who wants to play, and what just finished. */
export function boardRows(servers: GameServer[], results: ResultEntry[], limit: number): BoardRow[] {
  const live = servers.filter((s) => s.is_started).map(liveRow)
  const waiting = servers.filter((s) => !s.is_started).slice(0, MAX_WAITING).map(waitingRow)
  const ids = new Set(live.map((row) => row.id))
  const finished = results.map(finishedRow).filter((row): row is BoardRow => !!row && !ids.has(row.id))
  return [...live, ...waiting, ...finished].slice(0, limit)
}
