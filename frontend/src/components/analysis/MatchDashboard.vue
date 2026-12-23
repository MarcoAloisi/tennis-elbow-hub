<script setup lang="ts">
import { ref } from 'vue'
import { useAnalysisStore } from '@/stores/analysis'
import StatsTable from '@/components/analysis/StatsTable.vue'
import PerformanceOverview from '@/components/analysis/PerformanceOverview.vue'
import { BarChart2, Target, LineChart, User, ArrowDown, ArrowUp } from 'lucide-vue-next'
import { useMatchStats } from '@/composables/useMatchStats'

const emit = defineEmits(['back', 'openIdentityModal', 'openMatch'])

const store = useAnalysisStore()
const { aggregatedPlayerStats, aggregatedOpponentStats, getPercentClass } = useMatchStats(store)

const activeStatsTab = ref('global')
const showAllStats = ref(false)

const dashboardTabs = [
  { id: 'global', label: 'Global Statistics', icon: BarChart2 },
  { id: 'archetype', label: 'Your Archetype', icon: Target },
  { id: 'performance', label: 'Performance Overview', icon: LineChart }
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
  <div class="dashboard-container">
    <div class="dashboard-header">
        <button class="btn btn-ghost back-btn" @click="emit('back')">
            <span class="back-icon">←</span> Load Match Log Files
        </button>
        
        <div class="title-row">
            <h2 class="dashboard-title">Career Dashboard</h2>
            <div class="subtitle-actions">
                <button class="btn btn-secondary" @click="emit('openIdentityModal')">
                    <span class="btn-icon-left"><User :size="16" /></span> Manage Identity
                </button>
                
                <label class="toggle-switch" title="Hide CPU matches">
                    <input type="checkbox" v-model="store.filters.cpu" />
                    <span class="toggle-slider"></span>
                    <span class="toggle-label">Hide CPU</span>
                </label>
            </div>
        </div>
        
        <div class="filters-bar">
            <div class="filter-group">
                <label for="filter-opponent" class="filter-label">Search Opponent</label>
                <div class="search-container">
                    <input 
                        id="filter-opponent"
                        v-model="store.filters.opponent" 
                        placeholder="Type to search..." 
                        class="filter-input"
                        list="opponents-list"
                    />
                    <datalist id="opponents-list">
                        <option v-for="opp in store.availableOpponents" :key="(opp as string)" :value="opp" />
                    </datalist>
                </div>
            </div>

            <div class="filter-group">
                <label for="filter-elo-min" class="filter-label">Opponent ELO</label>
                <div class="filter-pair">
                    <input id="filter-elo-min" type="number" v-model.number="store.filters.eloMin" placeholder="Min" class="filter-input filter-number" />
                    <span class="range-separator">-</span>
                    <input id="filter-elo-max" type="number" v-model.number="store.filters.eloMax" placeholder="Max" class="filter-input filter-number" />
                </div>
            </div>

            <div class="filter-group">
                <label for="filter-date-start" class="filter-label">Date Range</label>
                <div class="filter-pair">
                    <input id="filter-date-start" type="date" v-model="store.filters.dateStart" class="filter-input" />
                    <span class="date-separator">to</span>
                    <input id="filter-date-end" type="date" v-model="store.filters.dateEnd" class="filter-input" />
                </div>
            </div>

            <div class="filter-group">
                <label for="filter-surface" class="filter-label">Surface</label>
                <select id="filter-surface" v-model="store.filters.surface" class="filter-select">
                    <option :value="null">All Surfaces</option>
                    <option value="Hard">Hard</option>
                    <option value="Clay">Clay</option>
                    <option value="Grass">Grass</option>
                    <option value="Indoor">Indoor</option>
                </select>
            </div>

            <div class="filter-group">
                <label for="filter-sets" class="filter-label">Match Format</label>
                <select id="filter-sets" v-model="store.filters.sets" class="filter-select">
                    <option :value="null">All Sets</option>
                    <option value="1">1 Set</option>
                    <option value="3">Best of 3</option>
                    <option value="5">Best of 5</option>
                </select>
            </div>
        </div>
    </div>

    <!-- Stats Section with Tabs -->
    <div class="stats-section" v-if="store.aggregateStats">
        <div class="stats-tabs-nav"><div class="seg" role="group" aria-label="Statistics view">
            <button 
                v-for="tab in dashboardTabs" 
                :key="tab.id"
                type="button"
                :aria-pressed="activeStatsTab === tab.id"
                @click="activeStatsTab = tab.id"
            >
                <component :is="tab.icon" :size="16" aria-hidden="true" />
                <span class="tab-label">{{ tab.label }}</span>
            </button>
        </div></div>

        <div class="stats-tab-content">
            <div v-if="activeStatsTab === 'global'" class="tab-panel">
                <div class="panel-header">
                    <div class="panel-title">
                        <span v-if="store.filters.opponent">
                            Vs {{ store.filters.opponent }}: 
                            <span :class="{'text-success': store.aggregateStats.wins > store.aggregateStats.losses, 'text-danger': store.aggregateStats.wins < store.aggregateStats.losses}">
                                {{ store.aggregateStats.wins }} - {{ store.aggregateStats.losses }}
                            </span>
                            <span class="text-muted text-sm"> ({{ store.aggregateStats.win_pct }}%)</span>
                        </span>
                        <span v-else class="match-count">
                            {{ store.aggregateStats.totalMatches }} Matches Analyzed
                        </span>
                    </div>
                    <div class="panel-controls">
                        <div class="seg" role="group" aria-label="Average or median">
                            <button 
                                type="button"
                                :aria-pressed="store.statsMode === 'avg'"
                                @click="store.statsMode = 'avg'"
                            >Average</button>
                            <button 
                                type="button"
                                :aria-pressed="store.statsMode === 'median'"
                                @click="store.statsMode = 'median'"
                            >Median</button>
                        </div>
                        <button class="btn btn-ghost btn-sm" @click="showAllStats = !showAllStats">
                            {{ showAllStats ? 'Collapse' : 'Expand All' }}
                        </button>
                    </div>
                </div>

                <div class="stats-grid stats-grid-3">
                    <div class="stat-item">
                        <div class="stat-value" :class="getPercentClass(store.aggregateStats.win_pct)">{{ store.aggregateStats.win_pct }}%</div>
                        <div class="stat-label">Match Win Rate</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value" :class="getPercentClass(store.aggregateStats.set_win_pct)">{{ store.aggregateStats.set_win_pct }}%</div>
                        <div class="stat-label">Set Win Rate</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value" :class="getPercentClass(store.aggregateStats.game_win_pct)">{{ store.aggregateStats.game_win_pct }}%</div>
                        <div class="stat-label">Game Win Rate</div>
                    </div>
                </div>

                <div class="stats-grid stats-grid-4">
                    <div class="stat-item">
                        <div class="stat-value">{{ Number(store.aggregateStats.winners).toFixed(1) }}</div>
                        <div class="stat-label">{{ store.statsMode === 'avg' ? 'Avg' : 'Med' }} Winners</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">{{ Number(store.aggregateStats.unforced_errors).toFixed(1) }}</div>
                        <div class="stat-label">{{ store.statsMode === 'avg' ? 'Avg' : 'Med' }} Errors</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">{{ Number(store.aggregateStats.aces).toFixed(1) }}</div>
                        <div class="stat-label">{{ store.statsMode === 'avg' ? 'Avg' : 'Med' }} Aces</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">{{ Number(store.aggregateStats.double_faults).toFixed(1) }}</div>
                        <div class="stat-label">{{ store.statsMode === 'avg' ? 'Avg' : 'Med' }} D.Faults</div>
                    </div>
                </div>
                
                <div v-if="showAllStats" class="expanded-stats">
                    <div class="comparison-header" v-if="store.filters.opponent">
                        <div class="col-left">You</div>
                        <div class="col-center">Stat</div>
                        <div class="col-right">{{ store.filters.opponent }}</div>
                    </div>
                    <StatsTable 
                        :player1="aggregatedPlayerStats"
                        :player2="store.filters.opponent ? aggregatedOpponentStats : {}"
                        category="all"
                        displayMode="grid"
                    />
                </div>
            </div>

            <div v-else-if="activeStatsTab === 'archetype'" class="tab-panel">
                <div class="coming-soon-panel">
                    <div class="coming-soon-icon-wrapper mod-target">
                        <Target :size="48" stroke-width="1.5" />
                    </div>
                    <h3>Your Playing Archetype</h3>
                    <p>Discover your unique playing style based on your match history. We'll analyze your patterns to identify whether you're an aggressive baseliner, a serve-and-volleyer, or something else entirely.</p>
                    <div class="feature-tags">
                        <span class="tag">Style Analysis</span>
                        <span class="tag">Strength Mapping</span>
                        <span class="tag">Comparison</span>
                    </div>
                    <span class="badge badge-coming-soon">Coming Soon</span>
                </div>
            </div>

            <div v-else-if="activeStatsTab === 'performance'" class="tab-panel">
                <PerformanceOverview />
            </div>
        </div>
    </div>

    <!-- Match List Table -->
    <div class="match-list-container">
        <table class="match-table">
            <thead>
                <tr>
                    <th class="col-result">Result</th>
                    <th class="col-date sortable-header" :aria-sort="store.sortDesc ? 'descending' : 'ascending'">
                        <button type="button" class="date-sort" @click="store.sortDesc = !store.sortDesc">
                            Date
                            <ArrowDown v-if="store.sortDesc" :size="16" aria-hidden="true" />
                            <ArrowUp v-else :size="16" aria-hidden="true" />
                        </button>
                    </th>
                    <th class="col-tournament">Tournament</th>
                    <th class="col-opponent">Opponent</th>
                    <th class="col-score">Score</th>
                    <th class="col-duration">Duration</th>
                    <th class="col-action">Action</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="(match, index) in store.filteredMatches" :key="index" @click="emit('openMatch', store.matches.indexOf(match))" class="clickable-row">
                    <td>
                        <template v-if="store.resultFor(match.info)">
                            <span class="result" :class="store.resultFor(match.info) === 'W' ? 'won' : 'lost'" aria-hidden="true">{{ store.resultFor(match.info) }}</span>
                            <span class="sr-only">{{ store.resultFor(match.info) === 'W' ? 'Won' : 'Lost' }}</span>
                        </template>
                    </td>
                    <td>
                        <div class="date-cell">
                            <span class="date-date">{{ formatDate(match.info?.date).split(',')[0] }}</span>
                            <span class="date-time">{{ formatDate(match.info?.date).split(',')[1] }}</span>
                        </div>
                    </td>
                    <td>{{ match.info?.tournament }}</td>
                    <td>
                        <div class="opponent-cell">
                            {{ match.player1.name === 'Player 1' ? match.player2.name : (match.player1.name === 'Player' ? match.player2.name : match.player1.name) }} 

                            <span class="vs-badge">vs</span> 
                            {{ match.player2.name }}
                        </div>
                    </td> 
                    <td class="score-cell">{{ match.info?.score }}</td>
                    <td>{{ match.info?.duration }}</td>
                    <td><button class="btn btn-sm btn-primary" :aria-label="`View ${match.info?.player1_name} vs ${match.info?.player2_name}, ${formatDate(match.info?.date)}`">View</button></td>
                </tr>
                <tr v-if="store.filteredMatches.length === 0">
                    <td colspan="7" class="text-center">No matches found matching filters</td>
                </tr>
            </tbody>
        </table>
    </div>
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

/* Tabs */

/* Category Filter */

/* ML Section */

/* Dashboard Styles */
.dashboard-container {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
}


.back-btn {
    padding-left: 0;
    color: var(--color-text-muted);
    font-size: var(--font-size-sm);
    display: flex;
    align-items: center;
    gap: var(--space-2);
}

.dashboard-title { /* Increased size */
    margin: 0;
}

.stat-value {
    font-size: var(--font-size-xl);
    font-weight: var(--font-weight-bold);
    color: var(--color-accent);
}

.stat-label {
    font-size: var(--font-size-sm);
    color: var(--color-text-muted);
}

.match-list-container {
    /* Positioned so the visually hidden result text scrolls with the table */
    position: relative;
    overflow-x: auto;
}

.date-sort {
    min-height: 32px;
    display: flex;
    align-items: center;
    gap: var(--space-1);
    font-weight: inherit;
    color: inherit;
}

.result {
    font-weight: var(--font-weight-bold);
}

.result.won { color: var(--color-win); }
.result.lost { color: var(--color-loss); }

.match-table {
    width: 100%;
    border-collapse: collapse;
    background: var(--color-bg-card);
    border-radius: var(--radius-lg);
    overflow: hidden;
}

.match-table th, .match-table td {
    padding: var(--space-3);
    text-align: left;
    border-bottom: 1px solid var(--color-border);
}

.match-table th {
    background: var(--color-bg-secondary);
    font-weight: var(--font-weight-semibold);
    color: var(--color-text-secondary);
}

.clickable-row {
    cursor: pointer;
    transition: background-color var(--transition-fast);
}

.clickable-row:hover {
    background-color: var(--color-bg-hover);
}

.score-cell {
    font-family: var(--font-mono);
    font-weight: var(--font-weight-bold);
}

/* NEW STYLES */

.text-success { color: var(--color-success); }
.text-danger { color: var(--color-error); }
.text-muted { color: var(--color-text-muted); }
.text-sm { font-size: var(--font-size-sm); }

.comparison-header {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    padding: 0 var(--space-4) var(--space-2);
    font-weight: var(--font-weight-bold);
    color: var(--color-text-secondary);
    border-bottom: 2px solid var(--color-border);
    margin-bottom: var(--space-2);
}
.col-left { text-align: right; }
.col-center { text-align: center; width: 160px;}
.col-right { text-align: left;}

/* Table Cell Styles */
.date-cell {
    display: flex;
    flex-direction: column;
}

.date-date {
    font-weight: var(--font-weight-medium);
}

.date-time {
    font-size: var(--font-size-xs);
    color: var(--color-text-muted);
}

.opponent-cell {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-weight: var(--font-weight-medium);
}

.vs-badge {
    font-size: var(--font-size-xs);
    color: var(--color-text-muted);
    background: var(--color-bg-secondary);
    padding: 2px var(--space-2);
    border-radius: var(--radius-sm);
}

/* ============================================
   MODERN STATS SECTION WITH TABS
   ============================================ */

.stats-section {
    background: var(--color-bg-card);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    overflow: hidden;
}

/* Tab Navigation */
.stats-tabs-nav {
    display: flex;
    gap: var(--space-1);
    padding: var(--space-3) var(--space-4);
    background: var(--color-bg-secondary);
    border-bottom: 1px solid var(--color-border);
}

/* Tab Content */
.stats-tab-content {
    padding: var(--space-4);
}

.tab-panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
}

/* Panel Header */
.panel-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-3);
}

.panel-title {
    font-size: var(--font-size-base);
    font-weight: var(--font-weight-medium);
    color: var(--color-text-secondary);
}

.match-count {
    color: var(--color-text-muted);
}

.panel-controls {
    display: flex;
    align-items: center;
    gap: var(--space-3);
}

/* Stats Grids */
.stats-grid {
    display: grid;
    gap: var(--space-4);
}

.stats-grid-3 {
    grid-template-columns: repeat(3, 1fr);
}

.stats-grid-4 {
    grid-template-columns: repeat(4, 1fr);
}

@media (max-width: 768px) {
    .stats-grid-3 {
        grid-template-columns: repeat(3, 1fr);
    }
    .stats-grid-4 {
        grid-template-columns: repeat(2, 1fr);
    }
}

@media (max-width: 480px) {
    .stats-grid-3,
    .stats-grid-4 {
        grid-template-columns: repeat(2, 1fr);
    }
}

/* Stat Items */
.stat-item {
    text-align: center;
    padding: var(--space-4);
    background: var(--color-bg-secondary);
    border-radius: var(--radius-md);
    transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.stat-item:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
}

.stat-item:hover {
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
}

.stat-item .stat-value {
    font-size: var(--font-size-xl);
    font-weight: var(--font-weight-bold);
    color: var(--color-text-primary);
    line-height: var(--line-height-tight);
}

.stat-item .stat-label {
    font-size: var(--font-size-xs);
    color: var(--color-text-muted);
    margin-top: var(--space-1);
    text-transform: uppercase;
    letter-spacing: var(--letter-spacing-wide);
}

/* Expanded Stats */
.expanded-stats {
    border-top: 1px solid var(--color-border);
    padding-top: var(--space-4);
    margin-top: var(--space-2);
}

/* Coming Soon Panels */
.coming-soon-panel {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    padding: var(--space-12) var(--space-6);
    background: var(--color-bg-secondary);
    border-radius: var(--radius-lg);
}

.coming-soon-panel h3 {
    margin-bottom: var(--space-2);
}

.coming-soon-panel p {
    max-width: 400px;
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
    line-height: var(--line-height-normal);
    margin-bottom: var(--space-4);
}

.feature-tags {
    display: flex;
    gap: var(--space-2);
    flex-wrap: wrap;
    justify-content: center;
    margin-bottom: var(--space-4);
}

.tag {
    padding: var(--space-1) var(--space-3);
    background: var(--color-bg-card);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-full);
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
}

.badge-coming-soon {
    padding: var(--space-1) var(--space-3);
    background: var(--color-accent);
    color: var(--color-text-inverse);
    border-radius: var(--radius-full);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-medium);
    text-transform: uppercase;
    letter-spacing: var(--letter-spacing-wide);
}

/* Btn Ghost Style */

.btn-sm {
    padding: var(--space-1) var(--space-3);
    font-size: var(--font-size-sm);
}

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

.dashboard-header {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
}

.title-row {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-4);
    margin-bottom: var(--space-4);
}

.subtitle-actions {
    display: flex;
    align-items: center;
    gap: var(--space-4);
}

.dashboard-title {
    margin: 0;
}

/* Sortable Table Header */
.sortable-header {
    cursor: pointer;
    user-select: none;
    transition: background-color 0.2s ease;
}

.sortable-header:hover {
    background: var(--color-bg-secondary);
}

/* Sort Button */

/* Toggle Switch */
.toggle-switch {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    cursor: pointer;
    user-select: none;
}

.toggle-switch input {
    display: none;
}

.toggle-slider {
    width: 40px;
    height: 22px;
    background: var(--color-bg-tertiary);
    border-radius: var(--radius-full);
    position: relative;
    transition: all 0.2s ease;
    border: 1px solid var(--color-border);
}

.toggle-slider::before {
    content: '';
    position: absolute;
    width: 16px;
    height: 16px;
    background: var(--color-text-muted);
    border-radius: 50%;
    top: 2px;
    left: 2px;
    transition: all 0.2s ease;
}

.toggle-switch input:checked + .toggle-slider {
    background: var(--color-accent);
    border-color: var(--color-accent);
}

.toggle-switch input:checked + .toggle-slider::before {
    transform: translateX(18px);
    background: white;
}

.toggle-label {
    font-size: var(--font-size-sm);
    color: var(--color-text-secondary);
    white-space: nowrap;
}

/* Identity Button */

.btn-icon-left {
    font-size: var(--font-size-base);
}

/* Date Separator */

/* Ensure filters-bar wraps nicely */

/* Dark mode text fixes */
.toggle-label {
    color: var(--color-text-secondary);
}

.range-separator {
    color: var(--color-text-muted);
    font-weight: var(--font-weight-bold);
}

.dashboard-header .filters-bar {
    align-self: stretch;
}
</style>

