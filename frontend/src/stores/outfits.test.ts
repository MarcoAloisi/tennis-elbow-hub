import { expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useOutfitsStore } from './outfits'

test('every page and filter asks for the same page size, so pages never overlap', async () => {
  const sizes: (string | null)[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    const size = new URL(url, 'http://localhost').searchParams.get('page_size')
    sizes.push(size)
    return { ok: true, json: async () => ({ items: [], total: 22, page: 1, page_size: Number(size), total_pages: 2 }) }
  })
  setActivePinia(createPinia())
  const store = useOutfitsStore()
  await store.fetchOutfits()
  await store.fetchOutfits({ page: 2 })
  await store.fetchOutfits({ category: 'Male' })
  expect(sizes).toEqual(['12', '12', '12'])
  expect(store.pagination.pageSize).toBe(12)
})
