<script setup lang="ts">
/**
 * Tour Logs Data Table Component
 * Displays filterable match statistics table with sortable columns
 */
import { ref, computed, watch } from 'vue'
import { ArrowDown, ArrowUp } from 'lucide-vue-next'
import { usePagination } from '@/composables/usePagination'
import { parseDate } from '@/stores/tourLogs'

const props = defineProps<{
    data: any[]
}>()

// Sorting state
const sortKey = ref('date')
const sortOrder = ref('desc') // 'asc' or 'desc'

// Table columns. `title` spells out the short label.
const columns = [
    // Match info
    { key: 'date', label: 'Date', width: '95px' },
    { key: 'player', label: 'Player', width: '120px' },
    { key: 'elo', label: 'ELO', width: '60px' },
    { key: 'result', label: 'Result', width: '90px' },
    { key: 'opponent', label: 'Opponent', width: '120px' },
    { key: 'opponentElo', label: 'Opp ELO', title: 'Opponent ELO', width: '70px' },
    { key: 'tournament', label: 'Tournament', width: '140px' },
    // Serve stats
    { key: 'firstServePct', label: '1st%', title: '1st serves in', width: '60px', format: 'pct' },
    { key: 'aces', label: 'Aces', width: '50px' },
    { key: 'doubleFaults', label: 'DF', title: 'Double faults', width: '45px' },
    { key: 'fastestServe', label: 'Fast', title: 'Fastest serve, km/h', width: '55px' },
    { key: 'avgFirstServeSpeed', label: '1stSpd', title: 'Average 1st serve, km/h', width: '60px', format: 'decimal' },
    { key: 'avgSecondServeSpeed', label: '2ndSpd', title: 'Average 2nd serve, km/h', width: '60px', format: 'decimal' },
    { key: 'firstServeWonPct', label: '1stW%', title: '1st serve points won', width: '60px', format: 'pct' },
    { key: 'secondServeWonPct', label: '2ndW%', title: '2nd serve points won', width: '65px', format: 'pct' },
    // Points
    { key: 'winners', label: 'Wnrs', title: 'Winners', width: '55px' },
    { key: 'forcedErrors', label: 'FE', title: 'Forced errors', width: '45px' },
    { key: 'unforcedErrors', label: 'UE', title: 'Unforced errors', width: '45px' },
    { key: 'totalPointsWon', label: 'Pts', title: 'Total points won', width: '50px' },
    // Return
    { key: 'returnPointsWonPct', label: 'Ret%', title: 'Return points won', width: '55px', format: 'pct' },
    { key: 'returnWinners', label: 'RetW', title: 'Return winners', width: '55px' },
    // Break points
    { key: 'breakPointsWonPct', label: 'BP%', title: 'Break points won', width: '55px', format: 'pct' },
    { key: 'breaksPerGamePct', label: 'Brk%', title: 'Return games won', width: '55px', format: 'pct' },
    // Saves
    { key: 'setPointsSaved', label: 'SPS', title: 'Set points saved', width: '50px' },
    { key: 'matchPointsSaved', label: 'MPS', title: 'Match points saved', width: '50px' },
    // Net
    { key: 'netPointsWonPct', label: 'Net%', title: 'Net points won', width: '55px', format: 'pct' },
    // Rallies
    { key: 'shortRalliesWonPct', label: 'Short%', title: 'Rallies under 5 shots won', width: '60px', format: 'pct' },
    { key: 'mediumRalliesWonPct', label: 'Med%', title: 'Rallies of 5 to 8 shots won', width: '55px', format: 'pct' },
    { key: 'longRalliesWonPct', label: 'Long%', title: 'Rallies over 8 shots won', width: '60px', format: 'pct' },
    { key: 'avgRallyLength', label: 'AvgRal', title: 'Average rally length', width: '60px', format: 'decimal' },
]

// Sorted data
const sortedData = computed(() => {
    if (!props.data || props.data.length === 0) return []
    
    return [...props.data].sort((a, b) => {
        let aVal = a[sortKey.value]
        let bVal = b[sortKey.value]
        
        if (sortKey.value === 'date') {
            aVal = parseDate(aVal)
            bVal = parseDate(bVal)
        }
        
        // Missing values go last in both directions, or they would fill the first pages
        const aMissing = aVal == null || aVal === ''
        const bMissing = bVal == null || bVal === ''
        if (aMissing || bMissing) return Number(aMissing) - Number(bMissing)
        
        // Handle strings
        if (typeof aVal === 'string' && typeof bVal === 'string') {
            const cmp = aVal.localeCompare(bVal, undefined, { sensitivity: 'base' })
            return sortOrder.value === 'asc' ? cmp : -cmp
        }
        
        // Handle numbers
        if (sortOrder.value === 'asc') {
            return aVal < bVal ? -1 : aVal > bVal ? 1 : 0
        } else {
            return aVal > bVal ? -1 : aVal < bVal ? 1 : 0
        }
    })
})

// Only one page of rows is rendered. Sorting and filtering cover the whole dataset.
const PAGE_SIZE = 50
const page = ref(1)
const scroller = ref<HTMLElement | null>(null)
const totalPages = computed(() => Math.ceil(sortedData.value.length / PAGE_SIZE))
const pageRows = computed(() => sortedData.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))
const { pageNumbers, showingRange, goToPage } = usePagination({
    currentPage: () => page.value,
    totalPages: () => totalPages.value,
    totalItems: () => sortedData.value.length,
    pageSize: PAGE_SIZE,
    onPageChange: (p) => {
        page.value = p
        if (scroller.value) scroller.value.scrollTop = 0
    }
})
watch(sortedData, () => goToPage(1))

// Toggle sort on column click
function toggleSort(key) {
    if (sortKey.value === key) {
        sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
    } else {
        sortKey.value = key
        sortOrder.value = 'desc'
    }
}

// Format cell value
function formatValue(value, format) {
    if (value === null || value === undefined) return '-'
    if (format === 'pct') return `${value.toFixed(0)}%`
    if (format === 'decimal') return value.toFixed(1)
    return value
}
</script>

<template>
    <div class="table-container">
        <div ref="scroller" class="table-scroll">
            <table class="data-table">
                <thead>
                    <tr>
                        <th 
                            v-for="col in columns" 
                            :key="col.key" 
                            :style="{ minWidth: col.width }"
                            :title="col.title"
                            :class="{ 'sortable': true, 'sorted': sortKey === col.key }"
                            :aria-sort="sortKey !== col.key ? undefined : sortOrder === 'asc' ? 'ascending' : 'descending'"
                            @click="toggleSort(col.key)"
                        >
                            <!-- Its click bubbles to the cell, so the padding stays clickable -->
                            <button type="button" class="th-content">
                                {{ col.label }}
                                <component :is="sortOrder === 'asc' ? ArrowUp : ArrowDown" v-if="sortKey === col.key" :size="16" aria-hidden="true" />
                            </button>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="(row, index) in pageRows" :key="index">
                        <td v-for="col in columns" :key="col.key" 
                            :class="{ 'player-cell': col.key === 'player' }">
                            {{ formatValue(row[col.key], col.format) }}
                        </td>
                    </tr>
                    <tr v-if="sortedData.length === 0">
                        <td :colspan="columns.length" class="empty-row">
                            No matches found
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
        <div class="table-footer">
            <span class="row-count" role="status">{{ showingRange.from }} to {{ showingRange.to }} of {{ showingRange.total }}</span>
            <div v-if="totalPages > 1" class="pagination-controls">
                <button type="button" class="page-btn nav-btn" :disabled="page <= 1" aria-label="Previous page" @click="goToPage(page - 1)">‹</button>
                <template v-for="(p, idx) in pageNumbers" :key="idx">
                    <span v-if="p === '...'" class="page-ellipsis">…</span>
                    <button
                        v-else
                        type="button"
                        class="page-btn"
                        :aria-current="p === page ? 'page' : undefined"
                        @click="goToPage(p)"
                    >{{ p }}</button>
                </template>
                <button type="button" class="page-btn nav-btn" :disabled="page >= totalPages" aria-label="Next page" @click="goToPage(page + 1)">›</button>
            </div>
        </div>
    </div>
</template>

<style scoped>
.table-container {
    background: var(--color-surface);
    border-radius: var(--radius-lg);
    overflow: hidden;
}

.table-scroll {
    overflow-x: auto;
    max-height: 600px;
    overflow-y: auto;
}

.data-table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--font-size-xs);
}

.data-table th {
    position: sticky;
    top: 0;
    background: var(--color-bg-secondary);
    padding: 0 var(--space-1);
    text-align: left;
    font-weight: var(--font-weight-semibold);
    color: var(--color-text-primary);
    border-bottom: 2px solid var(--color-border);
    white-space: nowrap;
    z-index: 1;
}

.data-table th.sortable {
    cursor: pointer;
    user-select: none;
    transition: background var(--transition-fast);
}

.data-table th.sortable:hover {
    background: var(--color-bg-tertiary); /* solid: the header sticks over the rows */
}

.data-table th.sorted {
    background: var(--color-bg-tertiary);
    color: var(--color-text-primary);
}

.th-content {
    display: flex;
    align-items: center;
    min-height: 32px;
    gap: var(--space-1);
    font-weight: inherit;
    color: inherit;
}

.data-table td {
    padding: var(--space-1) var(--space-1);
    border-bottom: 1px solid var(--color-border);
    color: var(--color-text-secondary);
    white-space: nowrap;
    font-size: var(--font-size-xs);
}

.data-table tbody tr:hover {
    background: var(--color-bg-hover);
}

.player-cell {
    color: var(--color-text-primary);
    font-weight: var(--font-weight-semibold);
}

.empty-row {
    text-align: center;
    padding: var(--space-8) !important;
    color: var(--color-text-secondary);
}

.table-footer {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
    justify-content: space-between;
    align-items: center;
    padding: var(--space-3) var(--space-4);
}

.row-count {
    font-size: var(--font-size-sm);
    color: var(--color-text-secondary);
}
</style>
