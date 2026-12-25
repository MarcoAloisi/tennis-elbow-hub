<script setup lang="ts">
/**
 * Stats Leaders Component
 * Shows average stats per player for each stat category
 */
const props = defineProps<{
    leaders: any[]
}>()

// Every value is the average of the player. The label says which end wins.
const statCategories = [
    {
        title: 'Serve',
        stats: [
            { key: 'firstServePct', label: 'Highest share of 1st serves in', format: 'pct', higher: true },
            { key: 'aces', label: 'Most aces per match', format: 'decimal', higher: true },
            { key: 'doubleFaults', label: 'Fewest double faults per match', format: 'decimal', higher: false },
            { key: 'fastestServe', label: 'Fastest serve, km/h', format: 'decimal', higher: true },
            { key: 'avgFirstServeSpeed', label: 'Fastest average 1st serve, km/h', format: 'decimal', higher: true },
            { key: 'avgSecondServeSpeed', label: 'Fastest average 2nd serve, km/h', format: 'decimal', higher: true },
            { key: 'firstServeWonPct', label: 'Most 1st serve points won', format: 'pct', higher: true },
            { key: 'secondServeWonPct', label: 'Most 2nd serve points won', format: 'pct', higher: true },
        ]
    },
    {
        title: 'Points',
        stats: [
            { key: 'winners', label: 'Most winners per match', format: 'decimal', higher: true },
            { key: 'forcedErrors', label: 'Fewest forced errors per match', format: 'decimal', higher: false },
            { key: 'unforcedErrors', label: 'Fewest unforced errors per match', format: 'decimal', higher: false },
            { key: 'totalPointsWon', label: 'Most points won per match', format: 'decimal', higher: true },
        ]
    },
    {
        title: 'Net and return',
        stats: [
            { key: 'netPointsWonPct', label: 'Most net points won', format: 'pct', higher: true },
            { key: 'returnPointsWonPct', label: 'Most return points won', format: 'pct', higher: true },
            { key: 'returnWinners', label: 'Most return winners per match', format: 'decimal', higher: true },
        ]
    },
    {
        title: 'Break points',
        stats: [
            { key: 'breakPointsWonPct', label: 'Most break points won', format: 'pct', higher: true },
            { key: 'breaksPerGamePct', label: 'Most return games won', format: 'pct', higher: true },
            { key: 'setPointsSaved', label: 'Most set points saved per match', format: 'decimal', higher: true },
            { key: 'matchPointsSaved', label: 'Most match points saved per match', format: 'decimal', higher: true },
        ]
    },
    {
        title: 'Rallies',
        stats: [
            { key: 'shortRalliesWonPct', label: 'Most rallies under 5 shots won', format: 'pct', higher: true },
            { key: 'mediumRalliesWonPct', label: 'Most rallies of 5 to 8 won', format: 'pct', higher: true },
            { key: 'longRalliesWonPct', label: 'Most rallies over 8 won', format: 'pct', higher: true },
            { key: 'avgRallyLength', label: 'Shortest rallies on average', format: 'decimal', higher: false },
            { key: 'avgRallyLength', label: 'Longest rallies on average', format: 'decimal', higher: true },
        ]
    },
]

// Get top 5 players for a stat
function getTopPlayers(statKey, higher) {
    return [...props.leaders]
        .filter(p => p[statKey] !== null && p[statKey] !== undefined)
        .sort((a, b) => higher ? b[statKey] - a[statKey] : a[statKey] - b[statKey])
        .slice(0, 5)
}

// Format value
function formatValue(value, format) {
    if (value === null || value === undefined) return '-'
    if (format === 'pct') return `${value.toFixed(1)}%`
    return value.toFixed(1)
}
</script>

<template>
    <div class="leaders">
        <section v-for="category in statCategories" :key="category.title">
            <h3>{{ category.title }}</h3>
            <div class="lists">
                <div v-for="stat in category.stats" :key="stat.label">
                    <h4>{{ stat.label }}</h4>
                    <ol>
                        <li v-for="player in getTopPlayers(stat.key, stat.higher)" :key="player.name">
                            <span class="name">{{ player.name }}</span>
                            <span>{{ formatValue(player[stat.key], stat.format) }}</span>
                        </li>
                    </ol>
                    <p v-if="getTopPlayers(stat.key, stat.higher).length === 0" class="no-data">No matches with this statistic</p>
                </div>
            </div>
        </section>
    </div>
</template>

<style scoped>
.leaders {
    display: grid;
    gap: var(--space-12);
    padding-top: var(--space-4);
}

.lists {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: var(--space-8);
    margin-top: var(--space-4);
}

h4 {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--color-text-secondary);
}

ol {
    margin-top: var(--space-2);
    font-size: var(--font-size-sm);
    font-variant-numeric: tabular-nums;
}

li {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-1) 0;
}

li:first-child {
    font-weight: var(--font-weight-bold);
}

.name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.no-data {
    font-size: var(--font-size-sm);
    color: var(--color-text-muted);
}
</style>
