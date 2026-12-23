// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createApp } from './main'

vi.mock('vite-ssg', () => ({ ViteSSG: (...args: unknown[]) => args }))
vi.mock('./App.vue', () => ({ default: {} }))

const [, , setup, options] = createApp as unknown as [unknown, unknown, (context: object) => void, object]

const newRouter = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/login'].map((path) => ({ path, name: path, component: {} })),
  })

// Prerenders `served`, then opens `url` in a browser that received that HTML.
async function htmlLeftToHydrate(served: string, url: string) {
  const app = { use() {} }
  const initialState = {}
  vi.stubEnv('SSR', true)
  setup({ app, router: newRouter(), initialState, routePath: served })

  vi.stubEnv('SSR', false)
  document.body.innerHTML = `<div id="app">${served}</div>`
  const router = newRouter()
  setup({ app, router, initialState })
  router.push(url)
  await router.isReady()
  return document.getElementById('app')!.innerHTML
}

afterEach(() => {
  vi.unstubAllEnvs()
})

test('hydrates the prerendered HTML only when it belongs to the page being opened', async () => {
  vi.stubGlobal('scrollTo', () => {})
  expect(options).toEqual({ hydration: true })
  expect(await htmlLeftToHydrate('/', '/')).toBe('/')
  expect(await htmlLeftToHydrate('/', '/login')).toBe('')
})
