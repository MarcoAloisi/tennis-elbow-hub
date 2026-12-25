import { expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAnalysisStore } from './analysis'

test('the result is told from the side of the identified player', () => {
  setActivePinia(createPinia())
  const store = useAnalysisStore()
  store.userAliases = ['Me'] as any
  const result = (player1_name: string, player2_name: string, score: string) =>
    store.resultFor({ player1_name, player2_name, score })

  expect(result('Me', 'Rival', '6/3 6/4')).toBe('W')
  expect(result('Rival', 'Me', '6/3 6/4')).toBe('L')
  expect(result('Me', 'Rival', '3/6 1/0 ret.')).toBe('W') // the log names the winner first
  // "zak." is a Polish retirement: only the API knows every language of the game
  expect(store.resultFor({ player1_name: 'Me', player2_name: 'Rival', score: '3/6 1/0 zak.', is_retirement: true })).toBe('W')
  expect(result('Rival', 'Someone', '6/3 6/4')).toBeNull()
  expect(result('Me', 'Rival', '')).toBeNull()
})
