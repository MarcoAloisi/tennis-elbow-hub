<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import ResultsTab from '@/components/scores/ResultsTab.vue'
import { useScoresStore, type MatchRef } from '@/stores/scores'
import { useAuthStore } from '@/stores/auth'
import { useWebSocket } from '@/composables/useWebSocket'
import { useModalAccessibility } from '@/composables/useModalAccessibility'
import { wsUrl } from '@/config/api'
import MatchCard from '@/components/scores/MatchCard.vue'
import FilterBar from '@/components/scores/FilterBar.vue'
import CourtStage from '@/components/court/CourtStage.vue'
import ErrorAlert from '@/components/common/ErrorAlert.vue'
import MonthlyOverview from '@/components/scores/MonthlyOverview.vue'
import PlayerDetailsModal from '@/components/players/PlayerDetailsModal.vue'
import MatchDetailModal from '@/components/scores/MatchDetailModal.vue'
import { Activity } from 'lucide-vue-next'

const store = useScoresStore()
const authStore = useAuthStore()
const activeTab = ref<'te4' | 'results'>('te4')
const showDetails = ref(false)
const detailsName = ref('')
const detailsElo = ref(0)
const detail = ref<MatchRef | null>(null)
const MOD_LABELS: Record<string, string> = { xkt: 'XKT', wtsl: 'WTSL' }

const liveCount = computed(() => store.servers.filter((s) => s.is_started).length)
const waitingCount = computed(() => store.servers.length - liveCount.value)
const modTotals = computed(() =>
  Object.entries(store.stats)
    .filter(([name]) => name !== 'date')
    .map(([name, m]) => ({
      name: MOD_LABELS[name] ?? name.charAt(0).toUpperCase() + name.slice(1),
      total: (m as any).total,
      title: `1 set ${(m as any).bo1}, Bo3 ${(m as any).bo3}, Bo5 ${(m as any).bo5}`,
    })),
)

// The match on court leaves the list, so it is not shown twice.
const onCourt = ref<string | null>(null)
const stage = ref<InstanceType<typeof CourtStage> | null>(null)
const listed = computed(() => store.filteredServers.filter((s) => s.match_id !== onCourt.value))
const isFiltered = computed(() => !!(store.filters.searchQuery || store.filters.surface || store.filters.startedOnly))

function showOnCourt(matchId: string) {
  onCourt.value = matchId
  // The card that had the focus is gone. On phones the court may be off screen.
  const el: HTMLElement | undefined = stage.value?.$el
  el?.focus({ preventScroll: true })
  el?.scrollIntoView({
    block: 'nearest',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  })
}

const showSignupPrompt = ref(false)
const signupPlayerName = ref('')

useModalAccessibility(showSignupPrompt, {
  onClose: () => { showSignupPrompt.value = false },
  containerSelector: '#live-signup-prompt',
})

// WebSocket for real-time updates
const { data: wsData, isConnected } = useWebSocket(wsUrl('/api/scores/ws'))

// The server pushes about every 5 s, so older data means its source is failing.
const STALE_MS = 20_000
const now = ref(Date.now())
let clock: ReturnType<typeof setInterval> | undefined
onMounted(() => { clock = setInterval(() => { now.value = Date.now() }, 5000) })
onUnmounted(() => clearInterval(clock))

const staleFor = computed(() => {
  const seconds = store.fetchedAt === null ? 0 : (now.value - store.fetchedAt) / 1000
  if (seconds * 1000 < STALE_MS) return ''
  if (seconds < 60) return `${Math.round(seconds)} seconds`
  const minutes = Math.floor(seconds / 60)
  return minutes === 1 ? '1 minute' : `${minutes} minutes`
})
const isLive = computed(() => isConnected.value && !staleFor.value)

// Update store when WebSocket receives data
watch(wsData, (newData) => {
  if (newData) {
    store.updateFromWebSocket(newData)
  }
})

// Initial fetch
onMounted(() => {
  store.fetchScores()
  store.fetchDailyStats()
  store.fetchMonthlyStats()
  store.fetchTopPlayers()
})

function handleRefresh() {
  store.fetchScores()
  store.fetchDailyStats()
  store.fetchMonthlyStats()
  store.fetchTopPlayers()
}

function handleFilterUpdate(newFilters: any) {
  Object.keys(newFilters).forEach(key => {
    store.setFilter(key as any, newFilters[key])
  })
}

function formatTime(isoString: string) {
  if (!isoString) return ''
  const date = new Date(isoString)
  return date.toLocaleTimeString()
}

function onSelectPlayer(payload: { name: string; elo: number }) {
  if (authStore.loading) return
  if (!authStore.user) {
    signupPlayerName.value = payload.name
    showDetails.value = false
    showSignupPrompt.value = true
    return
  }
  showSignupPrompt.value = false
  detailsName.value = payload.name
  detailsElo.value = payload.elo
  showDetails.value = true
}
</script>

<template>
  <div class="live-scores-view">
    <div class="page-header">
      <div class="header-content">
        <h1>Live scores</h1>
        <p class="finding">
          <span><i class="dot" :class="{ on: isLive }"></i><b>{{ liveCount }}</b> {{ liveCount === 1 ? 'match' : 'matches' }} live now</span>
          <span v-if="waitingCount > 0"><b>{{ waitingCount }}</b> waiting for an opponent</span>
          <span><b>{{ store.dailyStatsTotal }}</b> finished today</span>
          <span v-for="mod in modTotals" :key="mod.name" class="mod-total" :title="mod.title">
            {{ mod.name }} <b>{{ mod.total }}</b>
          </span>
          <span class="conn">
            <span role="status">{{ isConnected ? '' : store.fetchedAt ? 'Reconnecting…' : 'Connecting…' }}</span>
            <template v-if="staleFor"> Data is {{ staleFor }} old</template>
          </span>
        </p>
      </div>

      <div class="tools">
        <div class="seg" role="group" aria-label="View">
          <button type="button" :aria-pressed="activeTab === 'te4'" @click="activeTab = 'te4'">TE4 live</button>
          <button type="button" :aria-pressed="activeTab === 'results'" @click="activeTab = 'results'">Results</button>
        </div>
      </div>
    </div>

    <!-- TE4 content -->
    <template v-if="activeTab === 'te4'">
      <FilterBar
        class="filters"
        :filters="store.filters"
        @update:filters="handleFilterUpdate"
        @refresh="handleRefresh"
      />

      <ErrorAlert
        v-if="store.error"
        :message="store.error"
        type="error"
        @dismiss="store.clearError()"
      />

      <CourtStage
        ref="stage"
        v-model="onCourt"
        class="stage"
        @select-player="onSelectPlayer"
        @open-match-detail="detail = $event"
      />

      <!-- Keeps what follows below the fold until the matches arrive -->
      <div v-if="store.isLoading && !store.fetchedAt" class="matches-placeholder"></div>

      <div v-if="isFiltered && !store.filteredServers.length" class="empty-state">
        <div class="empty-icon-wrapper">
          <Activity class="empty-icon" :size="40" :stroke-width="1.5" />
        </div>
        <h3>No matches found</h3>
        <p>Try adjusting your filters</p>
      </div>

      <p v-if="listed.some((s) => s.is_started)" class="court-hint">Select a live match to show it on the court.</p>
      <div v-if="listed.length" class="matches-grid">
        <MatchCard
          v-for="server in listed"
          :key="server.match_id"
          :server="server"
          court-button
          @show-on-court="showOnCourt"
          @select-player="onSelectPlayer"
          @open-match-detail="detail = $event"
        />
      </div>

      <div v-if="store.lastUpdated" class="last-updated">
        Last updated {{ formatTime(store.lastUpdated) }}
      </div>

      <MonthlyOverview />

      <section class="how-it-works" aria-labelledby="how-heading">
        <h2 id="how-heading">How the board works</h2>
        <p class="intro-text">
          Matches update live over WebSocket, so the page needs no refresh. Each card shows ELO, surface, score, and duration.
          The court at the top shows one match large: the points on the floor, who serves and into which box, and
          break, set and match points. It picks the tensest match until you select one.
          The win probability bar updates as the match plays out. Click it for head-to-head form, or click a
          player's name for their full match history.
        </p>
      </section>
    </template>

    <ResultsTab v-else @open-match-detail="detail = $event" />

    <PlayerDetailsModal
      :open="showDetails"
      :name="detailsName"
      :elo="detailsElo"
      @close="showDetails = false"
    />

    <MatchDetailModal
      :open="detail !== null"
      :match="detail"
      :live-server="store.servers.find((s) => s.match_id === detail?.matchId)"
      @close="detail = null"
    />

    <div
      v-if="showSignupPrompt"
      id="live-signup-prompt"
      class="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Sign up to see player stats"
      @click.self="showSignupPrompt = false"
    >
      <div class="signup-prompt-card">
        <h2>See stats for {{ signupPlayerName }}</h2>
        <p>Sign up to view wins, losses, and recent matches for this player.</p>
        <div class="signup-prompt-actions">
          <RouterLink to="/signup" class="btn btn-primary">Sign up</RouterLink>
          <RouterLink to="/login" class="btn btn-secondary">Log in</RouterLink>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.live-scores-view {
  min-height: 100%;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: var(--space-4) var(--space-6);
  margin-bottom: var(--space-4);
}

.finding {
  margin-top: var(--space-2);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-4);
  font-size: var(--font-size-base);
  color: var(--color-text-secondary);
}

.finding {
  font-variant-numeric: tabular-nums;
}

.finding b {
  color: var(--color-text-primary);
  font-weight: var(--font-weight-semibold);
  font-variant-numeric: tabular-nums;
}

.dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: var(--space-2);
  border-radius: 50%;
  background: var(--color-text-muted);
}

.dot.on {
  background: var(--color-brand-live);
  animation: live-pulse 2s ease-out infinite;
}

@keyframes live-pulse {
  0% { box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.55); }
  70%, 100% { box-shadow: 0 0 0 8px rgba(34, 197, 94, 0); }
}

.mod-total,
.conn {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.mod-total b {
  color: var(--color-text-secondary);
}

.conn {
  margin-left: auto;
}

.filters {
  margin-bottom: var(--space-4);
}

.stage {
  margin-bottom: var(--space-4);
}

.matches-placeholder {
  height: 70svh;
}

.court-hint {
  margin-bottom: var(--space-3);
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: var(--space-16) var(--space-4);
  text-align: center;
}

.empty-state h3 {
  margin-bottom: var(--space-2);
}

.empty-state p {
  color: var(--color-text-muted);
  max-width: 300px;
}

.empty-icon-wrapper {
  color: var(--color-text-muted);
  margin-bottom: var(--space-4);
}

.matches-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  gap: var(--space-4);
}

.last-updated {
  margin-top: var(--space-4);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.how-it-works {
  margin-top: var(--space-12);
}

.intro-text {
  margin-top: var(--space-3);
  max-width: 65ch;
  color: var(--color-text-secondary);
}

.signup-prompt-card {
  padding: var(--space-6);
  background: var(--color-bg-secondary);
  border-radius: var(--radius-lg);
}

.signup-prompt-actions {
  display: flex;
  gap: var(--space-3);
}

.signup-prompt-actions a {
  text-decoration: none;
}

@media (max-width: 768px) {

  .matches-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .conn {
    margin-left: 0;
  }

  .court-hint {
    margin-bottom: var(--space-2);
  }
}

/* The totals load late: keep the tabs beside them and the second line reserved. */
@media (min-width: 481px) {
  .page-header {
    flex-wrap: nowrap;
  }
}

@media (max-width: 960px) {
  .finding {
    min-height: 52px;
    align-content: start;
  }
}

@media (max-width: 640px) {
  .finding {
    min-height: 46px;
    column-gap: var(--space-3);
    font-size: var(--font-size-sm);
  }
}

/* Three lines on the narrowest phones. */
@media (max-width: 374px) {
  .finding {
    min-height: 71px;
  }
}
</style>
