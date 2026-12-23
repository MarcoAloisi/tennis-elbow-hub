<script setup lang="ts">
/**
 * WTSL Tour Logs View
 * Main view for tour logs with subtabs, filters, and data display
 */
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useTourLogsStore } from '@/stores/tourLogs'
import TourLogsTable from '@/components/tourlogs/TourLogsTable.vue'
import StatsLeaders from '@/components/tourlogs/StatsLeaders.vue'
import PlayerStatsGrid from '@/components/tourlogs/PlayerStatsGrid.vue'
import { Table, Medal, ChartColumn, TriangleAlert } from 'lucide-vue-next'

const store = useTourLogsStore()
const showPlayerDropdown = ref(false)
const playerInput = ref('')
let debounceTimer = null

// Fetch data on mount
onMounted(() => {
    if (store.data.length === 0) {
        store.fetchData()
    }
})

// Subtab configuration
const tabs = [
    { id: 'data', label: 'Match Data', icon: Table },
    { id: 'leaders', label: 'Stats Leaders', icon: Medal },
    { id: 'playerstats', label: 'Player Stats', icon: ChartColumn },
]

// Debounced player filter update
function onPlayerInput(event) {
    const value = event.target.value
    playerInput.value = value
    showPlayerDropdown.value = true
    
    // Debounce the store update
    clearTimeout(debounceTimer)
    debounceTimer = setTimeout(() => {
        store.setPlayerFilter(value)
    }, 300)
}

// Select player from suggestion
function handleSelectPlayer(player) {
    playerInput.value = player
    store.selectPlayer(player)
    showPlayerDropdown.value = false
}

function resetFilters() {
    clearTimeout(debounceTimer)
    playerInput.value = ''
    store.resetFilters()
}

// Handle input focus/blur
function onPlayerInputFocus() {
    showPlayerDropdown.value = true
}

function onPlayerInputBlur() {
    // Delay to allow click on suggestion
    setTimeout(() => {
        showPlayerDropdown.value = false
    }, 200)
}
</script>

<template>
    <div class="tour-logs-view">
        <!-- Breadcrumb -->
        <RouterLink to="/online-tours/wtsl" class="btn btn-secondary back-link">
            ← Back to WTSL Tour
        </RouterLink>

        <!-- Header -->
        <div class="page-header">
            <div class="header-content">
                <h1>WTSL Tour Logs</h1>
                <p class="page-lead">Explore match statistics and leaderboards</p>
            </div>
        </div>

        <!-- Loading State -->
        <div v-if="store.isLoading" class="loading-container">
            <div class="loading-spinner"></div>
            <p>Loading tour logs data...</p>
        </div>

        <!-- Error State -->
        <div v-else-if="store.error" class="error-container">
            <span class="error-icon"><TriangleAlert :size="32" class="error-icon-color" /></span>
            <p>{{ store.error }}</p>
            <button @click="store.fetchData()" class="btn btn-primary">Retry</button>
        </div>

        <!-- Content -->
        <div v-else class="content-container">
            <!-- Filters Bar -->
            <div class="filters-bar">
                <!-- Player search with autocomplete -->
                <div class="filter-group player-filter">
                    <label for="tour-logs-player" class="filter-label">Search Player</label>
                    <div class="autocomplete-container">
                        <input 
                            id="tour-logs-player"
                            type="text" 
                            :value="playerInput" 
                            placeholder="Type player name..."
                            class="filter-input"
                            @input="onPlayerInput"
                            @focus="onPlayerInputFocus"
                            @blur="onPlayerInputBlur"
                        />
                        <div v-if="showPlayerDropdown && store.playerSuggestions.length > 0" class="autocomplete-dropdown">
                            <div 
                                v-for="player in store.playerSuggestions" 
                                :key="player"
                                class="autocomplete-item"
                                @mousedown="handleSelectPlayer(player)"
                            >
                                {{ player }}
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Tour filter -->
                <div class="filter-group">
                    <label for="tour-logs-tour" class="filter-label">Tour</label>
                    <select id="tour-logs-tour" v-model="store.filters.tour" class="filter-select">
                        <option value="all">All Tours</option>
                        <option value="atp">ATP</option>
                        <option value="wta">WTA</option>
                        <option value="dubs">Doubles</option>
                    </select>
                </div>

                <!-- Tournament filter with normalized names -->
                <div class="filter-group">
                    <label for="tour-logs-tournament" class="filter-label">Tournament</label>
                    <select id="tour-logs-tournament" v-model="store.filters.tournament" class="filter-select">
                        <option value="">All Tournaments</option>
                        <option v-for="t in store.uniqueTournaments" :key="(t as string)" :value="t">
                            {{ t }}
                        </option>
                    </select>
                </div>

                <!-- Date range -->
                <div class="filter-group">
                    <label for="tour-logs-from" class="filter-label">Date Range</label>
                    <div class="filter-pair">
                        <input id="tour-logs-from" aria-label="Date range start" type="date" v-model="store.filters.dateStart" class="filter-input" />
                        <span class="date-separator">to</span>
                        <input aria-label="Date range end" type="date" v-model="store.filters.dateEnd" class="filter-input" />
                    </div>
                </div>

                <button @click="resetFilters" class="btn btn-ghost">
                    Reset Filters
                </button>
            </div>

            <!-- Subtab Navigation -->
            <div class="seg subtab-nav" role="group" aria-label="Tour log view">
                <button 
                    v-for="tab in tabs" 
                    :key="tab.id"
                    type="button"
                    :aria-pressed="store.activeTab === tab.id"
                    @click="store.activeTab = tab.id"
                >
                    <component :is="tab.icon" :size="16" aria-hidden="true" />
                    {{ tab.label }}
                </button>
            </div>

            <!-- Tab Content -->
            <div class="tab-content">
                <!-- Match Data Tab -->
                <TourLogsTable 
                    v-if="store.activeTab === 'data'" 
                    :data="store.filteredData" 
                />

                <!-- Stats Leaders Tab -->
                <StatsLeaders 
                    v-if="store.activeTab === 'leaders'" 
                    :leaders="store.statsLeaders"
                />

                <!-- Player Stats Tab -->
                <PlayerStatsGrid 
                    v-if="store.activeTab === 'playerstats'" 
                    :stats="store.currentPlayerStats"
                />
            </div>

            <!-- Last Updated Footer -->
            <div v-if="store.latestMatchDate" class="tour-logs-footer">
                <span class="last-updated">Last match recorded: {{ store.latestMatchDate }}</span>
            </div>
        </div>
    </div>
</template>

<style scoped>
.tour-logs-view {
    min-height: calc(100vh - 200px);
}

.page-header {
    margin-bottom: var(--space-6);
}

/* Loading & Error */
.loading-container,
.error-container {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: var(--space-16);
    text-align: center;
    color: var(--color-text-secondary);
}

.loading-spinner {
    width: 40px;
    height: 40px;
    border: 3px solid var(--color-border);
    border-top-color: var(--color-brand-primary);
    border-radius: 50%;
    animation: spin 1s linear infinite;
    margin-bottom: var(--space-4);
}

@keyframes spin {
    to { transform: rotate(360deg); }
}

.error-icon {
    margin-bottom: var(--space-4);
}

.error-icon-color {
    color: var(--color-error);
}

/* Filters */

/* Player Autocomplete */
.player-filter {
    position: relative;
}

.autocomplete-container {
    position: relative;
}

.autocomplete-dropdown {
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    max-height: 200px;
    overflow-y: auto;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-top: none;
    border-radius: 0 0 var(--radius-md) var(--radius-md);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    z-index: 100;
}

.autocomplete-item {
    padding: var(--space-2) var(--space-3);
    cursor: pointer;
    color: var(--color-text-primary);
    font-size: var(--font-size-sm);
}

.autocomplete-item:hover {
    background: var(--color-bg-hover);
}

/* Subtabs */

/* Buttons */

/* Footer */
.tour-logs-footer {
    margin-top: var(--space-6);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border);
    text-align: right;
}

.last-updated {
    font-size: var(--font-size-sm);
    color: var(--color-text-muted);
    font-style: italic;
}

/* Responsive */

.subtab-nav {
    margin-bottom: var(--space-4);
}

.back-link {
    margin-bottom: var(--space-4);
}

.filters-bar {
    margin-bottom: var(--space-6);
}
</style>
