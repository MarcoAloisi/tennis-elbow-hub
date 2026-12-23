<script setup lang="ts">
import { ref } from 'vue'
import { useAnalysisStore } from '@/stores/analysis'
import StatsTable from '@/components/analysis/StatsTable.vue'
import StatsChart from '@/components/analysis/StatsChart.vue'
import AiInsights from '@/components/analysis/AiInsights.vue'
import { ClipboardList, BarChart, ArrowLeft, Trophy, Clock, Calendar } from 'lucide-vue-next'

const emit = defineEmits(['back'])

const store = useAnalysisStore()
const activeTab = ref('table')
const selectedCategory = ref('all')

const categories = [
  { value: 'all', label: 'All Stats' },
  { value: 'serve', label: 'Serve' },
  { value: 'rally', label: 'Rally' },
  { value: 'points', label: 'Points' },
  { value: 'break_points', label: 'Break Points' }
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
    <!-- Match Info Header -->
    <div class="match-info-card">
      <div class="match-info-header">
        <button class="btn btn-ghost" @click="emit('back')">
          <span class="icon-text">
              <ArrowLeft :size="16" /> Back to Dashboard
          </span>
        </button>
        <span class="badge badge-success">Analysis Complete</span>
      </div>
      
      <div class="match-info-content">
        <div class="players-display">
          <div class="player-side">
            <h2 class="player-name">{{ store.matchInfo?.player1_name }}</h2>
            <div class="player-meta" v-if="store.matchInfo?.player1_elo">
                <span class="elo-badge">ELO: {{ store.matchInfo.player1_elo }}</span>
            </div>
            <span class="player-label">Player 1</span>
          </div>
          <div class="vs-display">
            <span class="score-display">{{ store.matchInfo?.score }}</span>
            <span class="vs-text">vs</span>
          </div>
          <div class="player-side right">
            <h2 class="player-name">{{ store.matchInfo?.player2_name }}</h2>
            <div class="player-meta" v-if="store.matchInfo?.player2_elo">
                <span class="elo-badge">ELO: {{ store.matchInfo.player2_elo }}</span>
            </div>
            <span class="player-label">Player 2</span>
          </div>
        </div>
        
        <div class="match-meta">
          <span v-if="store.matchInfo?.tournament" class="icon-text">
            <Trophy :size="14" class="text-accent" /> {{ store.matchInfo.tournament }}
          </span>
          <span v-if="store.matchInfo?.duration" class="icon-text">
            <Clock :size="14" class="text-accent" /> {{ store.matchInfo.duration }}
          </span>
          <span v-if="store.matchInfo?.date" class="icon-text">
            <Calendar :size="14" class="text-accent" /> {{ formatDate(store.matchInfo.date) }}
          </span>
        </div>
      </div>
    </div>

    <!-- Tab Navigation -->
    <div class="seg view-tabs" role="group" aria-label="View">
      <button 
        type="button"
        :aria-pressed="activeTab === 'table'"
        @click="activeTab = 'table'"
      >
        <span class="icon-text"><ClipboardList :size="16" /> Statistics</span>
      </button>
      <button 
        type="button"
        :aria-pressed="activeTab === 'chart'"
        @click="activeTab = 'chart'"
      >
        <span class="icon-text"><BarChart :size="16" /> Charts</span>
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

      <div class="stats-container">
        <StatsTable 
          :player1="store.player1Stats"
          :player2="store.player2Stats"
          :category="selectedCategory"
        />
      </div>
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
code {
    background: var(--color-bg-primary);
    padding: 2px var(--space-2);
    border-radius: var(--radius-sm);
    font-family: var(--font-mono);
    word-break: break-all;
}

/* Analysis Results */

.match-info-card {
  background: var(--color-bg-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-6);
}

.match-info-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--space-6);
}

.match-info-content {
  text-align: center;
}

.players-display {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  gap: var(--space-6);
  align-items: center;
  margin-bottom: var(--space-4);
}

.player-side {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.player-name {
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-bold);
}

.player-label {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.vs-display {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-1);
}

.score-display {
  font-size: var(--font-size-lg);
  font-family: var(--font-mono);
  font-weight: var(--font-weight-bold);
  color: var(--color-accent);
}

.vs-text {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.match-meta {
  display: flex;
  justify-content: center;
  gap: var(--space-6);
  flex-wrap: wrap;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}

/* Tabs */

.tab-content {
  background: var(--color-bg-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-6);
}

/* Category Filter */
.category-filter {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-bottom: var(--space-4);
}

/* ML Section */

@media (max-width: 768px) {
  .players-display {
    grid-template-columns: 1fr;
    text-align: center;
  }
  
  .vs-display {
    order: -1;
  }
  
  .match-meta {
    flex-direction: column;
    gap: var(--space-2);
  }
}

/* Dashboard Styles */

/* NEW STYLES */

/* Table Cell Styles */

/* ============================================
   MODERN STATS SECTION WITH TABS
   ============================================ */

/* Tab Navigation */

/* Tab Content */

/* Panel Header */

/* Stats Grids */

/* Stat Items */

/* Expanded Stats */

/* Coming Soon Panels */

/* Btn Ghost Style */

/* ============================================
   PERCENTAGE COLOR CLASSES
   ============================================ */

.pct-danger {
    color: var(--color-pct-danger) !important;  /* Red for 0-30% */
}

.pct-warning {
    color: #f97316 !important;  /* Orange for 31-49% */
}

.pct-neutral {
    color: var(--color-text-primary) !important;  /* Default for 50-60% */
}

.pct-good {
    color: var(--color-success) !important;  /* Green for 61-89% */
}

.pct-excellent {
    color: var(--color-brand-primary) !important;  /* Neon yellow-green for 90%+ */
}

.pct-excellent {
    color: #D4FF5F !important;  /* Neon in dark mode */
}

/* ============================================
   HEADER LAYOUT
   ============================================ */

/* Sortable Table Header */

/* Sort Button */

/* Toggle Switch */

/* Identity Button */

/* Date Separator */

/* Ensure filters-bar wraps nicely */

/* Dark mode text fixes */




.player-meta {
    margin: var(--space-1) 0;
}

.elo-badge {
    display: inline-block;
    background: rgba(255, 255, 255, 0.1);
    padding: var(--space-1) var(--space-2);
    border-radius: var(--radius-sm);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-medium);
    color: var(--color-text-secondary);
    border: 1px solid rgba(255, 255, 255, 0.1);
}

.match-info-header {
  flex-wrap: wrap;
  gap: var(--space-2);
}

.view-tabs {
  margin: var(--space-6) 0 var(--space-4);
}
</style>

