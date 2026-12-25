import { expect, test } from 'vitest'
import { dropImpossiblePercentages, parseDate } from './tourLogs'

test('reads day-first dates, corrects month-first ones and rejects the rest', () => {
  expect(parseDate('9/12/2025')).toEqual(new Date(2025, 11, 9))
  expect(parseDate('8/26/2026')).toEqual(new Date(2026, 7, 26))
  for (const bad of ['', null, '########', 'Date']) expect(parseDate(bad)).toBeNull()
})

test('drops a percentage outside 0 to 100 and keeps every other value', () => {
  expect(dropImpossiblePercentages({ player: 'A', firstServePct: 645, netPointsWonPct: 100, returnPointsWonPct: 0, breakPointsWonPct: null, fastestServe: 219 }))
    .toEqual({ player: 'A', firstServePct: null, netPointsWonPct: 100, returnPointsWonPct: 0, breakPointsWonPct: null, fastestServe: 219 })
})
