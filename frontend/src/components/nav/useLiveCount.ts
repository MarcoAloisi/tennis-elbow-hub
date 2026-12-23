import { onMounted, onUnmounted, ref, watch } from 'vue'
import { apiUrl } from '@/config/api'
import { useScoresStore } from '@/stores/scores'

const STALE_MS = 20_000 // same rule as /live: data older than this is not live
const FIRST_ASK_MS = 3_000
const ASK_TIMEOUT_MS = 5_000

/**
 * Matches being played right now, or null when that is not known.
 *
 * Home and /live keep the store fresh through their own socket, so there the number is free. With `ask`, any other
 * page makes one small request every 20 s while its tab is visible. This never opens a socket.
 */
export function useLiveCount({ ask = false } = {}) {
  const count = ref<number | null>(null)

  onMounted(() => {
    const store = useScoresStore()
    let timer: ReturnType<typeof setTimeout> | undefined
    const freshFor = () => (store.fetchedAt === null ? 0 : Math.min(STALE_MS, STALE_MS - (Date.now() - store.fetchedAt)))

    function show() {
      const left = freshFor()
      count.value = left > 0 ? store.activeMatchCount : null
      clearTimeout(timer)
      timer = setTimeout(renew, left > 0 ? left : STALE_MS)
    }
    async function renew() {
      if (ask && !document.hidden) {
        const data = await fetch(apiUrl('/api/scores'), { signal: AbortSignal.timeout(ASK_TIMEOUT_MS) })
          .then((response) => (response.ok ? response.json() : null))
          .catch(() => null)
        // The page's own feed may have answered meanwhile. Compare server times: this device's clock can be wrong.
        if (data && !(Date.parse(data.timestamp) < Date.parse(store.lastUpdated ?? ''))) store.updateFromWebSocket(data)
      }
      show()
    }
    function onVisible() {
      if (document.hidden || freshFor() > 0) return
      count.value = null
      clearTimeout(timer)
      renew()
    }

    watch(() => store.fetchedAt, show)
    timer = setTimeout(renew, FIRST_ASK_MS)
    document.addEventListener('visibilitychange', onVisible)
    onUnmounted(() => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    })
  })

  return count
}
