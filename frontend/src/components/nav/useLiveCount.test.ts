// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createApp, nextTick, type App, type Ref } from 'vue'
import { useScoresStore } from '@/stores/scores'
import { useLiveCount } from './useLiveCount'

let app: App
let count: Ref<number | null>
let answer: () => unknown
const feed = (live: number, at = Date.now()) => ({
  servers: [...Array(live).fill({ is_started: true }), { is_started: false }],
  timestamp: new Date(at).toISOString(),
})
const wait = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); await nextTick() }

function mount(ask: boolean) {
  const pinia = createPinia()
  setActivePinia(pinia)
  app = createApp({ setup: () => { count = useLiveCount({ ask }); return () => null } })
  app.use(pinia).mount(document.createElement('div'))
}

beforeEach(() => {
  vi.useFakeTimers()
  answer = () => feed(3)
  vi.stubGlobal('fetch', vi.fn(async () => { const data = answer(); if (!data) throw new Error('down'); return { ok: true, json: async () => data } }))
})
afterEach(() => {
  app.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('says nothing until it knows, then counts only matches being played', async () => {
  mount(true)
  expect(count.value).toBeNull()
  await wait(3000)
  expect(count.value).toBe(3)
  answer = () => feed(0)
  await wait(20_000)
  expect(count.value).toBe(0)
})

test('the number goes away when the server is down, and comes back by itself', async () => {
  mount(true)
  await wait(3000)
  answer = () => null
  await wait(20_000)
  expect(count.value).toBeNull()
  answer = () => feed(2)
  await wait(20_000)
  expect(count.value).toBe(2)
})

test('an answer that is already old is not shown', async () => {
  const died = Date.now() - 600_000
  answer = () => feed(3, died)
  mount(true)
  await wait(50_000)
  expect(count.value).toBeNull()
})

test('while the page has its own feed it asks for nothing, and drops the number 20 s after the last tick', async () => {
  mount(false)
  const store = useScoresStore()
  for (let i = 0; i < 6; i++) {
    store.updateFromWebSocket(feed(4))
    await wait(5000)
  }
  expect(count.value).toBe(4)
  await wait(16_000)
  expect(count.value).toBeNull()
  expect(fetch).not.toHaveBeenCalled()
})
