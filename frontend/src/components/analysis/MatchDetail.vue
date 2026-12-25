<script setup lang="ts">
import { ref } from 'vue'
import { useAnalysisStore } from '@/stores/analysis'
import StatsTable from '@/components/analysis/StatsTable.vue'
import StatsChart from '@/components/analysis/StatsChart.vue'
import AiInsights from '@/components/analysis/AiInsights.vue'
import { ArrowLeft } from 'lucide-vue-next'

const emit = defineEmits(['back'])

const store = useAnalysisStore()
const activeTab = ref('table')
const selectedCategory = ref('all')

const categories = [
  { value: 'all', label: 'All' },
  { value: 'serve', label: 'Serve' },
  { value: 'rally', label: 'Rally' },
  { value: 'points', label: 'Points' },
  { value: 'break_points', label: 'Break points' }
]

function formatDate(dateStr: string) {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}
</script>

<template>
  <div class="match-detail-view">
    <button class="btn btn-ghost back-btn" @click="emit('back')">
      <ArrowLeft :size="16" aria-hidden="true" /> All matches
    </button>

    <header class="match-head">
      <div class="players-display">
        <div>
          <h2 class="player-name">{{ store.matchInfo?.player1_name }}</h2>
          <span v-if="store.matchInfo?.player1_elo">ELO {{ store.matchInfo.player1_elo }}</span>
        </div>
        <strong class="score-display">{{ store.matchInfo?.score }}</strong>
        <div>
          <h2 class="player-name">{{ store.matchInfo?.player2_name }}</h2>
          <span v-if="store.matchInfo?.player2_elo">ELO {{ store.matchInfo.player2_elo }}</span>
        </div>
      </div>
      <div class="match-meta">
        <span v-if="store.matchInfo?.tournament">{{ store.matchInfo.tournament }}</span>
        <span v-if="store.matchInfo?.duration" title="Duration">{{ store.matchInfo.duration }}</span>
        <span v-if="store.matchInfo?.date">{{ formatDate(store.matchInfo.date) }}</span>
      </div>
    </header>

    <!-- Tab Navigation -->
    <div class="seg view-tabs" role="group" aria-label="View">
      <button 
        type="button"
        :aria-pressed="activeTab === 'table'"
        @click="activeTab = 'table'"
      >
        Statistics
      </button>
      <button 
        type="button"
        :aria-pressed="activeTab === 'chart'"
        @click="activeTab = 'chart'"
      >
        Charts
      </button>
    </div>

    <!-- Tab Content: Statistics Table -->
    <div v-if="activeTab === 'table'" class="tab-content">
      <div class="category-filter">
        <button 
          v-for="cat in categories"
          :key="cat.value"
          type="button" class="chip"
          :aria-pressed="selectedCategory === cat.value"
          @click="selectedCategory = cat.value"
        >
          {{ cat.label }}
        </button>
      </div>

      <StatsTable
        :player1="store.player1Stats"
        :player2="store.player2Stats"
        :category="selectedCategory"
      />
    </div>

    <!-- Tab Content: Charts -->
    <div v-if="activeTab === 'chart'" class="tab-content">
      <StatsChart 
        :player1="store.player1Stats"
        :player2="store.player2Stats"
        :matchInfo="store.matchInfo"
      />
    </div>

    <!-- AI Coach Analysis -->
    <AiInsights />
  </div>
</template>

<style scoped>
.back-btn {
  padding-left: 0;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}

.match-head {
  margin-top: var(--space-4);
  text-align: center;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;
}

/* The same three columns as the table below, so each name sits over its numbers */
.players-display {
  display: grid;
  grid-template-columns: 1fr minmax(176px, auto) 1fr;
  gap: var(--space-4);
  align-items: center;
}

.players-display > :first-child {
  text-align: right;
}

.players-display > :last-child {
  text-align: left;
}

.player-name {
  font-size: var(--font-size-xl);
  overflow-wrap: anywhere;
}

.score-display {
  font-size: var(--font-size-xl);
  color: var(--color-text-primary);
}

.match-meta {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-4);
  margin-top: var(--space-4);
}

.view-tabs {
  margin: var(--space-6) 0 var(--space-4);
}

.tab-content {
  padding: var(--pad-card);
  background: var(--color-bg-card);
  border-radius: var(--radius-lg);
}

.category-filter {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-bottom: var(--space-4);
}

@media (max-width: 480px) {
  .players-display {
    grid-template-columns: 1fr auto 1fr;
    gap: var(--space-2);
  }

  .player-name,
  .score-display {
    font-size: var(--font-size-lg);
  }
}
</style>

