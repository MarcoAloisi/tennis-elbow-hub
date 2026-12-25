<script setup lang="ts">
import '@/assets/styles/filters.css'
import { computed, ref } from 'vue'
import { useAnalysisStore } from '@/stores/analysis'
import StatsTable from '@/components/analysis/StatsTable.vue'
import PerformanceOverview from '@/components/analysis/PerformanceOverview.vue'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-vue-next'
import { useMatchStats } from '@/composables/useMatchStats'

const emit = defineEmits(['back', 'openIdentityModal', 'openMatch'])

const store = useAnalysisStore()
const { aggregatedPlayerStats, aggregatedOpponentStats } = useMatchStats(store)

const activeStatsTab = ref('totals')
const showAllStats = ref(false)
const shownMatches = ref(25)

const dashboardTabs = [
  { id: 'totals', label: 'Statistics' },
  { id: 'performance', label: 'Over time' }
]

const names = computed(() => store.userAliases.length ? store.userAliases : [store.mainPlayerName])

const rates = computed(() => [
  { label: 'Matches won', value: store.aggregateStats.win_pct },
  { label: 'Sets won', value: store.aggregateStats.set_win_pct },
  { label: 'Games won', value: store.aggregateStats.game_win_pct },
])
const perMatch = computed(() => [
  { label: 'Winners', value: store.aggregateStats.winners },
  { label: 'Unforced errors', value: store.aggregateStats.unforced_errors },
  { label: 'Aces', value: store.aggregateStats.aces },
  { label: 'Double faults', value: store.aggregateStats.double_faults },
])

function opponentOf(info) {
  return names.value.includes(info?.player1_name) ? info?.player2_name : info?.player1_name
}

function formatDate(dateStr: string) {
  return dateStr ? new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : ''
}
</script>

<template>
  <div class="dashboard-container">
    <div class="dashboard-header">
        <button class="btn btn-ghost back-btn" @click="emit('back')">
            <ArrowLeft :size="16" aria-hidden="true" /> Upload other logs
        </button>

        <div class="title-row">
            <h2>{{ names.join(', ') }}</h2>
            <button class="btn btn-secondary btn-sm" @click="emit('openIdentityModal')">Change player</button>
        </div>

        <div class="filters-bar">
            <div class="filter-group">
                <label for="filter-opponent" class="filter-label">Opponent</label>
                <input id="filter-opponent" v-model="store.filters.opponent" class="filter-input" list="opponents-list" />
                <datalist id="opponents-list">
                    <option v-for="opp in store.availableOpponents" :key="(opp as string)" :value="opp" />
                </datalist>
            </div>

            <div class="filter-group">
                <label for="filter-elo-min" class="filter-label">Opponent ELO</label>
                <div class="filter-pair">
                    <input id="filter-elo-min" type="number" v-model.number="store.filters.eloMin" placeholder="Min" class="filter-input filter-number" />
                    <span>to</span>
                    <input id="filter-elo-max" type="number" v-model.number="store.filters.eloMax" placeholder="Max" class="filter-input filter-number" />
                </div>
            </div>

            <div class="filter-group">
                <label for="filter-date-start" class="filter-label">Date</label>
                <div class="filter-pair">
                    <input id="filter-date-start" type="date" v-model="store.filters.dateStart" class="filter-input" />
                    <span>to</span>
                    <input id="filter-date-end" aria-label="To date" type="date" v-model="store.filters.dateEnd" class="filter-input" />
                </div>
            </div>

            <div class="filter-group">
                <label for="filter-surface" class="filter-label">Surface</label>
                <select id="filter-surface" v-model="store.filters.surface" class="filter-select">
                    <option :value="null">All surfaces</option>
                    <option value="Hard">Hard</option>
                    <option value="Clay">Clay</option>
                    <option value="Grass">Grass</option>
                    <option value="Indoor">Indoor</option>
                </select>
            </div>

            <div class="filter-group">
                <label for="filter-sets" class="filter-label">Format</label>
                <select id="filter-sets" v-model="store.filters.sets" class="filter-select">
                    <option :value="null">All formats</option>
                    <option value="1">1 set</option>
                    <option value="3">Best of 3</option>
                    <option value="5">Best of 5</option>
                </select>
            </div>

            <label class="toggle-switch">
                <input type="checkbox" v-model="store.filters.cpu" />
                <span class="toggle-slider"></span>
                Hide matches against the computer
            </label>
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
                {{ tab.label }}
            </button>
        </div></div>

        <PerformanceOverview v-if="activeStatsTab === 'performance'" />

        <template v-else>
            <div class="panel-header">
                <span>
                    <template v-if="store.filters.opponent">Against {{ store.filters.opponent }}: {{ store.aggregateStats.wins }} won, {{ store.aggregateStats.losses }} lost</template>
                    <template v-else>{{ store.aggregateStats.totalMatches }} matches</template>
                </span>
                <div class="seg" role="group" aria-label="Average or median per match">
                    <button type="button" :aria-pressed="store.statsMode === 'avg'" @click="store.statsMode = 'avg'">Average</button>
                    <button type="button" :aria-pressed="store.statsMode === 'median'" @click="store.statsMode = 'median'">Median</button>
                </div>
            </div>

            <dl class="figures">
                <div v-for="figure in rates" :key="figure.label">
                    <dt>{{ figure.label }}</dt>
                    <dd>{{ figure.value }}%</dd>
                </div>
                <template v-if="!showAllStats">
                    <div v-for="figure in perMatch" :key="figure.label">
                        <dt>{{ figure.label }}</dt>
                        <dd>{{ Number(figure.value).toFixed(1) }}</dd>
                    </div>
                </template>
            </dl>

            <div v-if="showAllStats">
                <div class="comparison-header" v-if="store.filters.opponent">
                    <div>{{ names[0] }}</div>
                    <div>{{ store.filters.opponent }}</div>
                </div>
                <StatsTable
                    :player1="aggregatedPlayerStats"
                    :player2="store.filters.opponent ? aggregatedOpponentStats : {}"
                />
            </div>

            <button class="btn btn-secondary btn-sm more" @click="showAllStats = !showAllStats">
                {{ showAllStats ? 'Show fewer statistics' : 'Show all statistics' }}
            </button>
        </template>
    </div>

    <!-- Match List Table -->
    <div class="match-list-container">
        <table class="match-table">
            <thead>
                <tr>
                    <th><span class="wide-only">Result</span></th>
                    <th :aria-sort="store.sortDesc ? 'descending' : 'ascending'">
                        <button type="button" class="date-sort" @click="store.sortDesc = !store.sortDesc">
                            Date
                            <ArrowDown v-if="store.sortDesc" :size="16" aria-hidden="true" />
                            <ArrowUp v-else :size="16" aria-hidden="true" />
                        </button>
                    </th>
                    <th class="wide-only">Tournament</th>
                    <th>Opponent</th>
                    <th>Score</th>
                    <th><span class="sr-only">Open</span></th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="(match, index) in store.filteredMatches.slice(0, shownMatches)" :key="index" @click="emit('openMatch', store.matches.indexOf(match))" class="clickable-row">
                    <td>
                        <template v-if="store.resultFor(match.info)">
                            <span class="result" :class="store.resultFor(match.info) === 'W' ? 'won' : 'lost'" aria-hidden="true">{{ store.resultFor(match.info) }}</span>
                            <span class="sr-only">{{ store.resultFor(match.info) === 'W' ? 'Won' : 'Lost' }}</span>
                        </template>
                    </td>
                    <td class="date-cell">{{ formatDate(match.info?.date) }}</td>
                    <td class="wide-only">{{ match.info?.tournament }}</td>
                    <td class="opponent-cell">{{ opponentOf(match.info) }}</td>
                    <td class="score-cell">{{ match.info?.score }}</td>
                    <td class="open-cell">
                        <!-- Its click bubbles to the row -->
                        <button type="button" :aria-label="`Open the match against ${opponentOf(match.info)}, ${formatDate(match.info?.date)}`">
                            <ArrowRight :size="16" aria-hidden="true" />
                        </button>
                    </td>
                </tr>
                <tr v-if="store.filteredMatches.length === 0">
                    <td colspan="6" class="text-center">No matches with these filters</td>
                </tr>
            </tbody>
        </table>
    </div>
    <button v-if="store.filteredMatches.length > shownMatches" class="btn btn-secondary more" @click="shownMatches += 50">Show more matches</button>
  </div>
</template>

<style scoped>
.dashboard-container {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
}

.dashboard-header {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
}

.dashboard-header .filters-bar {
    align-self: stretch;
}

.back-btn {
    padding-left: 0;
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
}

.title-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    margin-bottom: var(--space-3);
}

/* Statistics */
.stats-section {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--pad-card);
    background: var(--color-bg-card);
    border-radius: var(--radius-lg);
}

.panel-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-3);
    color: var(--color-text-secondary);
}

.figures {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
    gap: var(--space-4);
}

.figures dt {
    font-size: var(--font-size-sm);
    color: var(--color-text-secondary);
}

.figures dd {
    margin: 0;
    font-size: var(--font-size-xl);
    font-weight: var(--font-weight-bold);
    font-variant-numeric: tabular-nums;
}

.comparison-header {
    display: grid;
    grid-template-columns: 1fr 176px 1fr; /* same columns as the table below */
    gap: var(--space-4);
    padding: var(--space-2) var(--space-4);
    font-weight: var(--font-weight-bold);
}

.comparison-header > :first-child {
    text-align: right;
}

.comparison-header > :last-child {
    grid-column: 3;
}

.more {
    align-self: flex-start;
}

/* Match list */
.match-list-container {
    /* Positioned so the visually hidden result text scrolls with the table */
    position: relative;
    overflow-x: auto;
}

.match-table {
    width: 100%;
    border-collapse: collapse;
    background: var(--color-bg-card);
    border-radius: var(--radius-lg);
    overflow: hidden;
}

.match-table th, .match-table td {
    padding: var(--space-3) var(--space-4);
    text-align: left;
    border: none;
    border-bottom: 1px solid var(--color-border);
}

.match-table tbody tr:last-child td {
    border-bottom: none;
}

.match-table th {
    font-weight: var(--font-weight-medium);
    color: var(--color-text-secondary);
}

.date-sort {
    min-height: 32px;
    display: flex;
    align-items: center;
    gap: var(--space-1);
    font-weight: inherit;
    color: inherit;
    cursor: pointer;
}

.result {
    font-weight: var(--font-weight-bold);
}

.result.won { color: var(--color-win); }
.result.lost { color: var(--color-loss); }

.clickable-row {
    cursor: pointer;
    transition: background-color var(--transition-fast);
}

.clickable-row:hover {
    background-color: var(--color-bg-hover);
}

.date-cell,
.score-cell {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
}

.opponent-cell,
.score-cell {
    font-weight: var(--font-weight-semibold);
}

.open-cell {
    width: 40px;
    color: var(--color-text-muted);
}

.open-cell button {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    color: inherit;
    cursor: pointer;
}

.clickable-row:hover .open-cell {
    color: var(--color-text-primary);
}

@media (max-width: 480px) {
    .comparison-header {
        grid-template-columns: 1fr 110px 1fr;
        gap: var(--space-2);
        padding: var(--space-2) 0;
    }
}

@media (max-width: 640px) {
    .wide-only {
        display: none;
    }

    .match-table th, .match-table td {
        padding: var(--space-3) var(--space-1);
        font-size: var(--font-size-sm);
    }

    .match-table :is(th, td):first-child {
        padding-left: var(--space-3);
    }
}

/* Toggle switch */
.toggle-switch {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: 40px;
    font-size: var(--font-size-sm);
    color: var(--color-text-secondary);
    cursor: pointer;
    user-select: none;
}

.toggle-switch input {
    position: absolute;
    opacity: 0;
}

.toggle-switch input:focus-visible + .toggle-slider {
    outline: 2px solid var(--color-brand-primary);
    outline-offset: 2px;
}

.toggle-slider {
    position: relative;
    width: 40px;
    height: 22px;
    background: var(--color-bg-tertiary);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-full);
    transition: background-color var(--transition-fast);
}

.toggle-slider::before {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 16px;
    height: 16px;
    background: var(--color-text-muted);
    border-radius: 50%;
    transition: transform var(--transition-fast);
}

.toggle-switch input:checked + .toggle-slider {
    background: var(--color-accent);
    border-color: var(--color-accent);
}

.toggle-switch input:checked + .toggle-slider::before {
    transform: translateX(18px);
    background: white;
}
</style>

