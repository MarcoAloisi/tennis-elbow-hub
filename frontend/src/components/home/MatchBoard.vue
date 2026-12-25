<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { apiUrl } from '@/config/api'
import type { ResultEntry } from '@/composables/useResults'
import { useLiveCount } from '@/components/nav/useLiveCount'
import { useScoresStore, type MatchRef } from '@/stores/scores'
import { boardRows, type BoardRow } from './board'
import HomeSection from './HomeSection.vue'

const MatchDetailModal = defineAsyncComponent(() => import('@/components/scores/MatchDetailModal.vue'))

const ROWS = 8
const REFRESH_MS = 60_000
const DAY_MS = 86_400_000
const LIVE_WAIT_MS = 3_000

const store = useScoresStore()
const liveCount = useLiveCount()
const results = ref<ResultEntry[]>([])
const finishedToday = ref<number | null>(null)
const status = ref<'loading' | 'ready' | 'failed'>('loading')
const detail = ref<MatchRef | null>(null)

async function resultsOf(day: number): Promise<{ results: ResultEntry[]; total: number }> {
  const date = new Date(day).toISOString().slice(0, 10)
  const response = await fetch(apiUrl(`/api/scores/results?date=${date}&page_size=20`))
  if (!response.ok) throw new Error(`HTTP error ${response.status}`)
  return response.json()
}

async function load() {
  try {
    const today = await resultsOf(Date.now())
    finishedToday.value = today.total
    // Just after midnight UTC today is almost empty.
    const before = today.results.length < ROWS ? (await resultsOf(Date.now() - DAY_MS)).results : []
    results.value = [...today.results, ...before]
    status.value = 'ready'
  } catch (e) {
    console.error('Failed to fetch results:', e)
    if (status.value === 'loading') status.value = 'failed'
  }
}

let timer: ReturnType<typeof setInterval> | undefined
let liveWait: ReturnType<typeof setTimeout> | undefined
const waited = ref(false)
onMounted(() => {
  load()
  liveWait = setTimeout(() => { waited.value = true }, LIVE_WAIT_MS)
  timer = setInterval(() => { if (!document.hidden) load() }, REFRESH_MS)
})
onUnmounted(() => { clearInterval(timer); clearTimeout(liveWait) })

// Both answers first: finished matches drawn alone would be pushed down by the live ones.
const settled = computed(() => status.value !== 'loading' && (liveCount.value !== null || !!store.error || waited.value))

// Old live scores are worse than none: without fresh data only finished matches are listed.
const servers = computed(() => (liveCount.value === null ? [] : store.servers))
const rows = computed(() => boardRows(servers.value, results.value, ROWS))

const STATE = { live: 'Live', waiting: 'Open', final: 'Final' }
const label = (row: BoardRow) => `${row.hasLog ? 'Game log' : STATE[row.state]}: ${row.sides.map((s) => s.name).join(' vs ')}`
function openLog(row: BoardRow) {
  detail.value = { matchId: row.id, player1: row.sides[0].name, player2: row.sides[1].name }
}
</script>

<template>
  <HomeSection title="Live and latest matches" to="/live" link="All live scores">
    <template #note><p class="note">{{ finishedToday === null ? '' : `${finishedToday} finished today` }}</p></template>

    <ul v-if="rows.length || !settled" class="board" :aria-busy="!settled">
      <template v-if="settled">
        <li v-for="row in rows" :key="row.id" class="row" :class="row.state">
          <div class="state">
            <b><i v-if="row.state === 'live'" class="dot"></i>{{ STATE[row.state] }}</b>
            <span>{{ row.surface }}</span>
          </div>
          <div class="sides">
            <div v-for="(side, i) in row.sides" :key="i" class="side" :class="{ winner: side.winner }">
              <span class="name">{{ side.name }}</span>
              <small v-if="side.elo">{{ side.elo }}</small>
              <i v-if="side.serving" class="ball" role="img" aria-label="Serving"></i>
              <span class="sets"><span v-for="(games, n) in side.sets" :key="n">{{ games }}</span></span>
              <span v-if="row.state === 'live'" class="points">{{ side.points }}</span>
            </div>
          </div>
          <button v-if="row.hasLog" type="button" class="cover" :aria-label="label(row)" @click="openLog(row)"></button>
          <RouterLink v-else :to="row.state === 'final' ? '/live?view=results' : '/live'" class="cover" :aria-label="label(row)" />
        </li>
      </template>
      <li v-for="n in ROWS" v-else :key="n" class="row" aria-hidden="true"></li>
    </ul>
    <div v-else class="failed">
      <p>The matches could not be loaded.</p>
      <button type="button" class="btn btn-secondary btn-sm" @click="status = 'loading'; load()">Try again</button>
    </div>

    <MatchDetailModal v-if="detail" open :match="detail" @close="detail = null" />
  </HomeSection>
</template>

<style scoped>
.board {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
  grid-auto-rows: 64px;
  gap: 2px;
  overflow: hidden;
  border-radius: var(--radius-lg);
}

.row {
  position: relative;
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr);
  align-items: center;
  gap: var(--gap-group);
  padding: 0 var(--pad-card);
  background: var(--color-surface);
  font-variant-numeric: tabular-nums;
  transition: background-color var(--transition-fast);
}

.row:has(.cover:hover) {
  background: var(--color-bg-secondary);
}

.cover {
  position: absolute;
  inset: 0;
}

.cover:focus-visible {
  outline-offset: -2px;
}

.state {
  display: grid;
  gap: 2px;
  min-width: 0;
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
}

.state span,
.name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.state b {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  font-weight: var(--font-weight-semibold);
}

.live .state b {
  color: var(--color-brand-live);
}

.dot,
.ball {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-brand-live);
}

.ball {
  background: var(--color-ball);
}

.sides {
  display: grid;
  grid-template-columns: minmax(0, 1fr); /* a long name gives way, never the score */
  gap: var(--space-1);
}

.side {
  display: flex;
  align-items: center;
  gap: var(--gap-control);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-tight);
  color: var(--color-text-secondary);
}

.live .name,
.waiting .side:first-child .name,
.winner .name,
.winner .sets {
  color: var(--color-text-primary);
}

.winner .name {
  font-weight: var(--font-weight-bold);
}

.side small {
  font-size: var(--font-size-xs);
}

.sets {
  flex: none;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 16px;
  gap: var(--gap-control);
  margin-left: auto;
  text-align: right;
}

.live .sets :last-child {
  color: var(--color-score);
  font-weight: var(--font-weight-semibold);
}

.points {
  flex: none;
  width: 24px;
  text-align: right;
  font-weight: var(--font-weight-bold);
  color: var(--color-score);
}

.failed {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--gap-group);
  padding: var(--pad-card);
  background: var(--color-surface);
  border-radius: var(--radius-lg);
}

@media (max-width: 768px) {
  .row:nth-child(n + 6) {
    display: none;
  }
}

/* The smallest phones: five sets and the points leave no room for the ELO. */
@media (max-width: 360px) {
  .row {
    gap: var(--gap-control);
  }

  .side small {
    display: none;
  }

  .sets {
    gap: var(--space-1);
  }
}
</style>
