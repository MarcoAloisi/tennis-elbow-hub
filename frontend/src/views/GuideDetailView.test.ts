import { afterEach, expect, test, vi } from 'vitest'
import { createHead } from '@unhead/vue/server'
import { createPinia } from 'pinia'
import { createSSRApp } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { renderToString } from 'vue/server-renderer'
import GuideDetailView from './GuideDetailView.vue'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

test('shows the same guide date in every time zone, so it matches the prerendered HTML', async () => {
  const guide = { title: 'T', content: '', created_at: '2026-06-26T08:01:08Z' }
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => guide }))
  vi.stubEnv('TZ', 'Pacific/Honolulu') // still June 25 there

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/guides/:slug', component: GuideDetailView }],
  })
  await router.push('/guides/t')
  const app = createSSRApp(GuideDetailView).use(createPinia()).use(router).use(createHead())
  expect(await renderToString(app)).toContain('>June 26, 2026<')
})
