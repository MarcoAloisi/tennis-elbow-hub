import { expect, it } from 'vitest'
import { boardRows } from './board'

const live = (id: string, over = {}) => ({
  match_id: id, match_name: 'Ana vs Bea', is_started: true, elo: 1200, other_elo: 1100, surface_name: '0033 Miami WTA 1000', surface_display: 'Hard Court',
  game_info: { mode_display: 'Singles' }, live_state: { sets: [['6', '4'], ['2', '1']], current_points: ['40', '15'], server: 2 }, ...over,
}) as any
const result = (id: string, over = {}) => ({ match_id: id, match_name: 'Ana vs Bea', winner: 'Bea', score: '3/6 4/6', surface: 'Clay Court', mod: 'xkt', p1_elo: 1200, p2_elo: 0, ...over })

it('lists live matches, then who is waiting, then finished ones', () => {
  const rows = boardRows([live('a'), live('w', { is_started: false })], [result('b'), result('c')], 3)
  expect(rows.map((r) => [r.id, r.state])).toEqual([['a', 'live'], ['w', 'waiting'], ['b', 'final']])
  expect(rows[0].sides[1]).toMatchObject({ name: 'Bea', sets: ['4', '1'], points: '15', serving: true })
  expect(rows[2].sides[1]).toMatchObject({ sets: ['6', '6'], winner: true, elo: null })
})

it('does not list a match twice, nor one without a score', () => {
  expect(boardRows([live('a')], [result('a'), result('d', { score: '...' }), result('e', { match_name: 'Ana vs [.Bot' })], 5).map((r) => r.id)).toEqual(['a'])
})

it('hides the placeholder ELO of doubles and copes with an unreadable score', () => {
  const [row] = boardRows([live('a', { match_name: 'Ana & Bea', other_elo: 3319, game_info: { mode_display: 'Doubles' }, live_state: null })], [], 1)
  expect(row.sides.map((s) => [s.name, s.elo, s.sets.length])).toEqual([['Ana & Bea', null, 0], ['Opponents', null, 0]])
})
