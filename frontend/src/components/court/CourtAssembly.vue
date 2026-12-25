<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import LiveCourt from './LiveCourt.vue'
import { PRESSURE_LABEL, pressureOf, sideNames } from './state'
import { useFeaturedMatch } from './useFeaturedMatch'

const { match, liveMatches, isReplay, loading } = useFeaturedMatch()
const summary = computed(() => {
  if (!match.value) return ''
  const pressure = pressureOf(match.value)
  const sets = match.value.live_state?.sets.map((set) => set.join('–')).join(' ')
  return [sideNames(match.value).filter(Boolean).join(' vs '), sets, pressure && PRESSURE_LABEL[pressure.type].toLowerCase()].filter(Boolean).join(', ')
})

// The court stays put while its parent scrolls past, and that distance builds it. The page scroll itself is untouched.
const DONE_AT = 0.65
const MIN_DISTANCE = 100
const root = ref<HTMLElement | null>(null)
const progress = ref(0)
let raf = 0
function measure() {
  raf ||= requestAnimationFrame(() => {
    raf = 0
    const court = root.value?.getBoundingClientRect()
    const track = root.value?.parentElement?.getBoundingClientRect()
    const hero = root.value?.previousElementSibling?.getBoundingClientRect()
    if (!court || !track || !hero) return
    const start = hero.right <= court.left + 1 ? track.top : hero.bottom // beside the text, or under it
    const distance = track.bottom - start - court.height
    // When the matches could not be loaded the column is short: show the court built, not in pieces for good.
    progress.value = distance < MIN_DISTANCE ? 1 : Math.min(1, Math.max(0, (court.top - start) / distance / DONE_AT))
  })
}
onMounted(() => {
  measure()
  addEventListener('scroll', measure, { passive: true })
  addEventListener('resize', measure)
})
onUnmounted(() => {
  removeEventListener('scroll', measure)
  removeEventListener('resize', measure)
  cancelAnimationFrame(raf)
})
</script>

<template>
  <div ref="root" class="court-assembly">
    <LiveCourt class="court" :match="match" :loading="loading" :progress="progress" />
    <RouterLink v-if="summary" to="/live" class="now-playing">
      <b :class="{ live: !isReplay }">{{ isReplay ? 'Replay' : `${liveMatches.length} live` }}</b> {{ summary }}
    </RouterLink>
  </div>
</template>

<style scoped>
.court-assembly {
  position: sticky;
  top: 60px;
  z-index: 1;
  display: flex;
  flex-direction: column;
  height: min(100svh - 60px, 720px); /* shorter than the column beside it, or there is no scroll left to build it */
  padding-bottom: var(--space-4);
  background: var(--color-bg-primary);
}

.court {
  flex: 1;
}

.now-playing {
  align-self: flex-start;
  max-width: calc(100% - 180px); /* clear of the floating buttons */
  padding: var(--space-3) var(--space-4);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  background: var(--color-surface);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-secondary);
}

.now-playing:hover {
  background: var(--color-bg-secondary);
  color: var(--color-text-primary);
}

.now-playing b {
  margin-right: var(--space-2);
  color: var(--color-text-primary);
}

.now-playing b.live {
  color: var(--color-brand-live);
}

@media (max-width: 1024px) {
  .court-assembly {
    top: 56px;
    height: 44svh;
    padding-bottom: var(--space-2);
  }

  .now-playing {
    max-width: 100%;
  }
}

@media (max-width: 768px) {
  /* A long name gives way to "Match point" instead of running under it. */
  .court :deep(.end[class*='pressure-']) {
    max-width: 50%;
  }
}
</style>
