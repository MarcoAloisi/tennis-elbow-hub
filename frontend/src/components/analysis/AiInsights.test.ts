// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, expect, test, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import { useAnalysisStore } from '@/stores/analysis'
import AiInsights from './AiInsights.vue'

afterEach(() => {
  vi.unstubAllGlobals()
})

test('shows markup in the AI answer as text and still formats its markdown', async () => {
  const name = '<img src=x onerror="alert(1)">'
  const analysis = JSON.stringify({
    match_summary: `**${name}** won\n- 36 winners`,
    strengths: [{ title: name, explanation: name }],
    areas_for_improvement: [{ title: name, explanation: name }],
    tactical_insights: [{ title: name, explanation: name }],
    key_takeaways: [name],
  })
  vi.stubGlobal('fetch', async () => ({ json: async () => ({ success: true, analysis }) }))

  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useAnalysisStore()
  store.matches = [{ info: {}, player1: { name }, player2: { name: 'B' } }] as any
  const root = document.createElement('div')
  createApp(AiInsights).use(pinia).mount(root)
  root.querySelector<HTMLButtonElement>('.ai-analyze-btn')!.click()
  await vi.waitFor(() => expect(root.querySelector('.ai-sections')).not.toBeNull())
  await nextTick()

  expect(root.querySelector('img')).toBeNull()
  expect(root.textContent!.split(name)).toHaveLength(9)
  expect(root.querySelector('.section-body strong')!.textContent).toBe(name)
  expect(root.querySelector('.ai-bullet-text')!.textContent).toBe('36 winners')
})
