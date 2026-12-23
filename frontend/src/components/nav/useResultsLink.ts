import { nextTick, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const TABS = '.live-scores-view .tools .seg button'

/**
 * Makes /live?view=results open the Results tab.
 *
 * LiveScoresView keeps its tab in local state, so this presses the tab from outside and copies the visitor's own choice
 * to the URL. Delete this file once the view reads `route.query.view` itself.
 */
export function useResultsLink() {
  const route = useRoute()
  const router = useRouter()
  const wantsResults = () => route.query.view === 'results'

  async function openTab() {
    if (route.path !== '/live') return
    await nextTick()
    const tab = document.querySelectorAll<HTMLButtonElement>(TABS)[wantsResults() ? 1 : 0]
    if (tab?.getAttribute('aria-pressed') === 'false') tab.click()
  }
  function onClick(event: MouseEvent) {
    const tab = (event.target as Element).closest?.(TABS)
    if (!tab) return
    const results = tab === document.querySelectorAll(TABS)[1]
    if (results !== wantsResults()) router.replace(results ? '/live?view=results' : '/live')
  }

  watch(() => route.fullPath, openTab, { flush: 'post' })
  onMounted(() => {
    openTab()
    document.addEventListener('click', onClick)
  })
  onUnmounted(() => document.removeEventListener('click', onClick))
}
