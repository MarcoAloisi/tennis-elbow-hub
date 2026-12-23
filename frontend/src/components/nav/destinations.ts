import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'

export type Destination = 'live' | 'results' | 'guides' | 'outfits' | 'analysis' | 'tours'

/** In order of use (API calls per visitor, 9 to 23 Dec 2026). */
export const DESTINATIONS: Record<Destination, { to: string; label: string }> = {
  live: { to: '/live', label: 'Live' },
  results: { to: '/live?view=results', label: 'Results' },
  guides: { to: '/guides', label: 'Guides' },
  outfits: { to: '/outfit-gallery', label: 'Outfits' },
  analysis: { to: '/analysis', label: 'Match analysis' },
  tours: { to: '/online-tours', label: 'Online tours' },
}

/** `aria-current` for a link: "page" on the page itself, "true" on the pages under it. */
export function useCurrent() {
  const route = useRoute()
  // The prerendered /live knows nothing of ?view=, so the first render ignores it too.
  const mounted = ref(false)
  onMounted(() => { mounted.value = true })

  function section(): Destination | undefined {
    const path = route.path
    if (path === '/live') return mounted.value && route.query.view === 'results' ? 'results' : 'live'
    if (path.startsWith('/guides')) return 'guides'
    if (path === '/outfit-gallery') return 'outfits'
    if (path === '/analysis') return 'analysis'
    if (path.startsWith('/online-tours') || path === '/tour-logs') return 'tours'
  }
  function current(key: Destination): 'page' | 'true' | undefined {
    if (section() !== key) return undefined
    return route.path === '/live' || route.path === DESTINATIONS[key].to || route.path === '/online-tours/xkt' ? 'page' : 'true'
  }
  return { section, current }
}
