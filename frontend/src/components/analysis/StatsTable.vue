<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps({
  player1: {
    type: Object,
    required: true
  },
  player2: {
    type: Object,
    required: true
  },
  category: {
    type: String,
    default: 'all'
  }
})

// Define stat categories
const statCategories = {
  serve: [
    { key: 'first_serve_in', label: '1st serves in', format: 'rate_pct', path: 'serve', total: 'first_serve_total' },
    { key: 'aces', label: 'Aces', format: 'num', path: 'serve' },
    { key: 'double_faults', label: 'Double faults', format: 'num', path: 'serve', lower: true },
    { key: 'avg_first_serve_kmh', label: 'Average 1st serve', format: 'speed', path: 'serve' },
    { key: 'avg_second_serve_kmh', label: 'Average 2nd serve', format: 'speed', path: 'serve' },
    { key: 'fastest_serve_kmh', label: 'Fastest serve', format: 'speed', path: 'serve' }
  ],
  rally: [
    { key: 'short_rallies_won', label: 'Rallies under 5 shots won', format: 'rate_pct', path: 'rally', total: 'short_rallies_total' },
    { key: 'normal_rallies_won', label: 'Rallies of 5 to 8 won', format: 'rate_pct', path: 'rally', total: 'normal_rallies_total' },
    { key: 'long_rallies_won', label: 'Rallies over 8 won', format: 'rate_pct', path: 'rally', total: 'long_rallies_total' },
    { key: 'avg_rally_length', label: 'Average rally length', format: 'dec', path: 'rally' }
  ],
  points: [
    { key: 'winners', label: 'Winners', format: 'num', path: 'points' },
    { key: 'forced_errors', label: 'Forced errors', format: 'num', path: 'points', lower: true },
    { key: 'unforced_errors', label: 'Unforced errors', format: 'num', path: 'points', lower: true },
    { key: 'points_on_first_serve_won', label: '1st serve points won', format: 'rate_pct', path: 'points', total: 'points_on_first_serve_total' },
    { key: 'points_on_second_serve_won', label: '2nd serve points won', format: 'rate_pct', path: 'points', total: 'points_on_second_serve_total' },
    { key: 'return_points_won', label: 'Return points won', format: 'rate_pct', path: 'points', total: 'return_points_total' },
    { key: 'return_winners', label: 'Return winners', format: 'num', path: 'points' },
    { key: 'net_points_won', label: 'Net points won', format: 'rate_pct', path: 'points', total: 'net_points_total' },
    { key: 'total_points_won', label: 'Total points won', format: 'num', path: 'points' }
  ],
  break_points: [
    { key: 'break_points_won', label: 'Break points won', format: 'rate_pct', path: 'break_points', total: 'break_points_total' },
    { key: 'break_games_won', label: 'Return games won', format: 'rate_pct', path: 'break_points', total: 'break_games_total' },
    { key: 'set_points_saved', label: 'Set points saved', format: 'num', path: 'break_points' },
    { key: 'match_points_saved', label: 'Match points saved', format: 'num', path: 'break_points' }
  ],
  general: [
    { key: 'elo_diff', label: 'ELO change', format: 'num', path: 'general' }
  ]
}

const displayStats = computed(() => {
  if (props.category === 'all') {
    return Object.values(statCategories).flat()
  }
  return statCategories[props.category] || []
})

function getValue(player, stat) {
  // Special case for nested keys in same path (like avg serve speed)
  const key = stat.key || stat.keyAlias
  const section = player[stat.path]
  if (!section) return 0
  return section[key] ?? 0
}

function getTotal(player, stat) {
  if (!stat.total) return null
  const section = player[stat.path]
  return section?.[stat.total] ?? 0
}

function formatValue(player, stat) {
  const val = getValue(player, stat)
  const total = getTotal(player, stat)
  
  // Helper to round visual numbers
  const r = (n) => Math.round(n)
  
  switch (stat.format) {
    case 'pct':
      return `${val.toFixed(1)}%`
    case 'speed':
      return `${val.toFixed(0)} km/h`
    case 'ratio':
      return total ? `${r(val)}/${r(total)}` : r(val).toString()
    case 'rate_pct':
      if (!total) return val ? `${val.toFixed(1)}%` : '0/0'
      return `${r(val)}/${r(total)} (${Math.round((val / total) * 100)}%)`
    case 'dec':
      return val.toFixed(1)
    case 'num':
      // Round to 1 decimal for aggregate averages, whole number for integers
      return Number.isInteger(val) ? val.toString() : Number(val).toFixed(1)
    default:
      // Round floating point numbers for display
      const numVal = Number(val)
      if (isNaN(numVal)) return val.toString()
      return Number.isInteger(numVal) ? numVal.toString() : numVal.toFixed(1)
  }
}

const isComparison = computed(() => {
    return props.player2 && Object.keys(props.player2).length > 0
})

function hasData(player, stat) {
    if (!player || !player[stat.path]) return false
    return true
}

function getComparisonValue(player, stat) {
  const v = getValue(player, stat)
  
  if (stat.format === 'rate_pct') {
    const t = getTotal(player, stat)
    if (t > 0) return (v / t) * 100
    return 0
  }
  
  return v
}

function isWinner(stat) {
  // If not comparing, no winner/loser colors
  if (!isComparison.value) return { p1: false, p2: false }

  const v1 = getComparisonValue(props.player1, stat)
  const v2 = getComparisonValue(props.player2, stat)
  
  // Checking equality to avoid highlighting draws
  // Use epsilon for floats
  if (Math.abs(v1 - v2) < 0.1) return { p1: false, p2: false }

  // For stats where lower is better (errors), reverse comparison
  if (stat.lower) {
    return { p1: v1 < v2, p2: v2 < v1 }
  }
  return { p1: v1 > v2, p2: v2 > v1 }
}

</script>

<template>
  <div class="stats-table" :class="{ 'single-col': !isComparison }">
    <div v-for="stat in displayStats" :key="stat.key" class="stats-row">
      <div class="stats-value left" :class="{ winner: isWinner(stat).p1 }">{{ formatValue(player1, stat) }}</div>
      <div class="stats-label">{{ stat.label }}</div>
      <div v-if="isComparison" class="stats-value right" :class="{ winner: isWinner(stat).p2 }">{{ formatValue(player2, stat) }}</div>
    </div>
  </div>
</template>

<style scoped>
.stats-row {
  display: grid;
  grid-template-columns: 1fr 176px 1fr;
  gap: var(--space-4);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
}

.stats-row:last-child {
  border-bottom: none;
}

.stats-value {
  font-weight: var(--font-weight-medium);
  font-variant-numeric: tabular-nums;
}

.stats-value.left {
  text-align: right;
}

.stats-value.winner {
  color: var(--color-win);
  font-weight: var(--font-weight-bold);
}

.stats-label {
  text-align: center;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}

/* One player: name and number side by side, in as many columns as fit */
.single-col {
  columns: 320px;
  column-gap: var(--space-8);
}

.single-col .stats-row {
  display: flex;
  flex-direction: row-reverse;
  justify-content: space-between;
  align-items: baseline;
  padding: var(--space-2) 0;
  break-inside: avoid;
}

@media (max-width: 480px) {
  .stats-row {
    grid-template-columns: 1fr 110px 1fr;
    gap: var(--space-2);
    padding: var(--space-3) 0;
    font-size: var(--font-size-sm);
  }
}
</style>
