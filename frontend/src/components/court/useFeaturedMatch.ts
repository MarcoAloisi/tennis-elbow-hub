import { computed, onUnmounted, ref, shallowRef, watch } from 'vue'
import { useScoresStore, type GameServer } from '@/stores/scores'
import { mostTense, pressureOf } from './state'
import { lastReplay, type Replay } from './replay'

const MIN_STAY_MS = 20_000
const POINT_MS = 6500 // time to serve, rally and win the point
const FINAL_MS = 6000

/** Which match is on court: the visitor's pick, else the most tense one, and the last match replayed when nothing is live. */
export function useFeaturedMatch() {
  const store = useScoresStore()
  const liveMatches = computed(() => store.servers.filter((s) => s.is_started))
  const id = ref<string | null>(null)
  let picked = false
  let since = 0

  function put(match: GameServer | undefined) {
    if (match?.match_id === (id.value ?? undefined)) return
    id.value = match?.match_id ?? null
    since = Date.now()
  }
  function pick(matchId: string) {
    picked = true
    id.value = matchId
  }

  watch(liveMatches, (matches) => {
    const current = matches.find((s) => s.match_id === id.value)
    if (!current) {
      picked = false
      return put(mostTense(matches))
    }
    if (picked || pressureOf(current) || Date.now() - since < MIN_STAY_MS) return
    const tensest = mostTense(matches)
    if (tensest && pressureOf(tensest)) put(tensest)
  }, { immediate: true })

  const replay = shallowRef<Replay | null>(null)
  const frame = ref(0)
  const paused = ref(false)
  const searching = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  let unmounted = false

  function play() {
    clearTimeout(timer)
    if (paused.value || !replay.value) return
    const ended = frame.value >= replay.value.frames.length - 1
    timer = setTimeout(() => {
      frame.value = ended ? replay.value!.start : frame.value + 1
      play()
    }, ended ? FINAL_MS : POINT_MS)
  }

  watch([() => liveMatches.value.length, () => store.fetchedAt !== null], async ([live, fetched]) => {
    clearTimeout(timer)
    if (live) replay.value = null
    if (live || !fetched) return
    searching.value = true
    const found = await lastReplay().catch(() => null)
    searching.value = false
    if (!found || unmounted || liveMatches.value.length) return
    paused.value ||= matchMedia('(prefers-reduced-motion: reduce)').matches
    frame.value = paused.value ? found.frames.length - 1 : found.start
    replay.value = found
    play()
  }, { immediate: true })

  onUnmounted(() => {
    unmounted = true
    clearTimeout(timer)
  })

  const isReplay = computed(() => !!replay.value)
  return {
    liveMatches,
    replay,
    isReplay,
    paused,
    match: computed<GameServer | null>(() =>
      isReplay.value ? replay.value!.frames[frame.value] : liveMatches.value.find((s) => s.match_id === id.value) ?? null,
    ),
    loading: computed(() => searching.value || (store.isLoading && store.fetchedAt === null)),
    isFinal: computed(() => isReplay.value && frame.value >= replay.value!.frames.length - 1),
    pick,
    togglePause() {
      paused.value = !paused.value
      play()
    },
  }
}
