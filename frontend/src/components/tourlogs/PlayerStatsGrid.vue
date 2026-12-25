<script setup lang="ts">
/**
 * Averages of one player, or of the whole tour when no player is selected
 */
import { computed } from 'vue'

const props = defineProps<{ stats: any }>()
const isTour = computed(() => props.stats?.name === 'Tour Average')

const number = (value: number) => value.toFixed(1)
const percent = (value: number) => `${value.toFixed(1)}%`
const speed = (value: number) => `${value.toFixed(0)} km/h`

const groups: { title: string; stats: [key: string, label: string, format: (value: number) => string][] }[] = [
    {
        title: 'Serve',
        stats: [
            ['firstServePct', '1st serves in', percent],
            ['firstServeWonPct', '1st serve points won', percent],
            ['secondServeWonPct', '2nd serve points won', percent],
            ['aces', 'Aces', number],
            ['doubleFaults', 'Double faults', number],
            ['avgFirstServeSpeed', 'Average 1st serve', speed],
            ['avgSecondServeSpeed', 'Average 2nd serve', speed],
            ['fastestServe', 'Fastest serve', speed],
        ],
    },
    {
        title: 'Points',
        stats: [
            ['winners', 'Winners', number],
            ['forcedErrors', 'Forced errors', number],
            ['unforcedErrors', 'Unforced errors', number],
            ['netPointsWonPct', 'Net points won', percent],
            ['totalPointsWon', 'Total points won', number],
            ['shortRalliesWonPct', 'Rallies under 5 shots won', percent],
            ['mediumRalliesWonPct', 'Rallies of 5 to 8 won', percent],
            ['longRalliesWonPct', 'Rallies over 8 won', percent],
            ['avgRallyLength', 'Average rally length', number],
        ],
    },
    {
        title: 'Return and break points',
        stats: [
            ['returnPointsWonPct', 'Return points won', percent],
            ['returnWinners', 'Return winners', number],
            ['breakPointsWonPct', 'Break points won', percent],
            ['breaksPerGamePct', 'Return games won', percent],
            ['setPointsSaved', 'Set points saved', number],
            ['matchPointsSaved', 'Match points saved', number],
        ],
    },
]
</script>

<template>
    <div v-if="stats" class="averages">
        <h2>{{ isTour ? 'All players' : stats.name }}</h2>
        <p class="matches">Averages of {{ isTour ? `${stats.playerCount} players` : `${stats.matches} matches` }}</p>
        <div class="groups">
            <section v-for="group in groups" :key="group.title">
                <h3>{{ group.title }}</h3>
                <dl>
                    <div v-for="[key, label, format] in group.stats" :key="key">
                        <dt>{{ label }}</dt>
                        <dd>{{ stats[key] == null ? '-' : format(Number(stats[key])) }}</dd>
                    </div>
                </dl>
            </section>
        </div>
    </div>
    <p v-else class="empty">No matches with these filters</p>
</template>

<style scoped>
.averages {
    padding-top: var(--space-4);
}

.matches,
dt {
    color: var(--color-text-secondary);
}

.groups {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
    gap: var(--space-6);
    margin-top: var(--space-6);
}

dl {
    margin-top: var(--space-2);
}

dl > div {
    display: flex;
    justify-content: space-between;
    gap: var(--space-4);
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--color-border);
}

dd {
    margin: 0;
    font-weight: var(--font-weight-semibold);
    font-variant-numeric: tabular-nums;
}

.empty {
    padding: var(--space-12) 0;
    text-align: center;
    color: var(--color-text-muted);
}
</style>
