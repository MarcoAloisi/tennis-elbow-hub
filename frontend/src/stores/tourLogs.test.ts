import { expect, test } from 'vitest'
import { parseDate } from './tourLogs'

test('reads day-first dates, corrects month-first ones and rejects the rest', () => {
  expect(parseDate('9/12/2025')).toEqual(new Date(2025, 11, 9))
  expect(parseDate('8/26/2026')).toEqual(new Date(2026, 7, 26))
  for (const bad of ['', null, '########', 'Date']) expect(parseDate(bad)).toBeNull()
})
