<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { Line } from 'vue-chartjs'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip
} from 'chart.js'
import { useAnalysisStore } from '@/stores/analysis'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip)

const store = useAnalysisStore()

// Stat options grouped by category
const statOptions = [
  { group: 'General', items: [
    { key: 'elo_cumulative', label: 'ELO rating', unit: '', decimals: 0 },
    { key: 'elo_change', label: 'ELO change per match', unit: '', decimals: 0 },
    { key: 'win_pct_rolling', label: 'Matches won so far', unit: '%', decimals: 1 },
  ]},
  { group: 'Serve', items: [
    { key: 'first_serve_pct', label: '1st serves in', unit: '%', decimals: 1 },
    { key: 'aces', label: 'Aces', unit: '', decimals: 0 },
    { key: 'double_faults', label: 'Double faults', unit: '', decimals: 0 },
    { key: 'avg_first_serve_kmh', label: 'Average 1st serve', unit: ' km/h', decimals: 0 },
    { key: 'avg_second_serve_kmh', label: 'Average 2nd serve', unit: ' km/h', decimals: 0 },
    { key: 'fastest_serve_kmh', label: 'Fastest serve', unit: ' km/h', decimals: 0 },
    { key: 'first_serve_won_pct', label: '1st serve points won', unit: '%', decimals: 1 },
    { key: 'second_serve_won_pct', label: '2nd serve points won', unit: '%', decimals: 1 },
  ]},
  { group: 'Rally', items: [
    { key: 'avg_rally_length', label: 'Average rally length', unit: '', decimals: 1 },
    { key: 'short_rally_won_pct', label: 'Rallies under 5 shots won', unit: '%', decimals: 1 },
    { key: 'medium_rally_won_pct', label: 'Rallies of 5 to 8 won', unit: '%', decimals: 1 },
    { key: 'long_rally_won_pct', label: 'Rallies over 8 won', unit: '%', decimals: 1 },
  ]},
  { group: 'Points', items: [
    { key: 'winners', label: 'Winners', unit: '', decimals: 0 },
    { key: 'unforced_errors', label: 'Unforced errors', unit: '', decimals: 0 },
    { key: 'forced_errors', label: 'Forced errors', unit: '', decimals: 0 },
    { key: 'net_points_won_pct', label: 'Net points won', unit: '%', decimals: 1 },
    { key: 'return_points_won_pct', label: 'Return points won', unit: '%', decimals: 1 },
    { key: 'total_points_won_pct', label: 'Total points won', unit: '%', decimals: 1 },
  ]},
  { group: 'Break points', items: [
    { key: 'break_points_won_pct', label: 'Break points won', unit: '%', decimals: 1 },
    { key: 'set_points_saved', label: 'Set points saved', unit: '', decimals: 0 },
    { key: 'match_points_saved', label: 'Match points saved', unit: '', decimals: 0 },
  ]}
]

const selectedStat = ref('elo_cumulative')

const currentStatMeta = computed(() => {
  for (const group of statOptions) {
    const found = group.items.find(i => i.key === selectedStat.value)
    if (found) return found
  }
  return { key: selectedStat.value, label: selectedStat.value, unit: '', decimals: 1 }
})

function getThemeColor(variable: string): string {
  const styles = getComputedStyle(document.documentElement)
  return styles.getPropertyValue(variable).trim()
}

const timeRanges = [
  { value: '1M', label: '1M' },
  { value: '3M', label: '3M' },
  { value: '6M', label: '6M' },
  { value: '1Y', label: '1Y' },
  { value: 'ALL', label: 'All' }
]
const selectedTimeRange = ref('ALL')

const filteredTimeSeries = computed(() => {
  const ts = store.matchTimeSeries
  if (!ts) return null
  
  const allValues = ts.stats[selectedStat.value] || []

  if (selectedTimeRange.value === 'ALL') {
    return {
      dates: ts.dates,
      opponents: ts.opponents,
      values: allValues
    }
  }

  // Find the most recent match date to use as 'now' instead of actual today
  // Since ts.rawDates is already sorted ascending by the store, the last valid date is simply at the end.
  let latestDate: Date | null = null
  for (let i = ts.rawDates.length - 1; i >= 0; i--) {
    if (ts.rawDates[i]) {
      latestDate = ts.rawDates[i]
      break
    }
  }

  if (!latestDate) return { dates: ts.dates, opponents: ts.opponents, values: allValues }
  
  const cutoffDate = new Date(latestDate.getTime())
  if (selectedTimeRange.value === '1M') cutoffDate.setMonth(latestDate.getMonth() - 1)
  else if (selectedTimeRange.value === '3M') cutoffDate.setMonth(latestDate.getMonth() - 3)
  else if (selectedTimeRange.value === '6M') cutoffDate.setMonth(latestDate.getMonth() - 6)
  else if (selectedTimeRange.value === '1Y') cutoffDate.setFullYear(latestDate.getFullYear() - 1)

  const filteredDates: string[] = []
  const filteredOpponents: string[] = []
  const filteredValues: number[] = []

  for (let i = 0; i < ts.rawDates.length; i++) {
    const d = ts.rawDates[i]
    if (d && d >= cutoffDate) {
      filteredDates.push(ts.dates[i])
      filteredOpponents.push(ts.opponents[i])
      filteredValues.push(allValues[i])
    }
  }

  // Always show at least some data if filtering removed everything
  if (filteredValues.length === 0) {
     return {
      dates: ts.dates,
      opponents: ts.opponents,
      values: allValues
    }
  }

  return {
    dates: filteredDates,
    opponents: filteredOpponents,
    values: filteredValues
  }
})

const chartData = computed(() => {
  const fts = filteredTimeSeries.value
  if (!fts || !fts.values.length) return null

  const primaryColor = getThemeColor('--color-player-1')

  return {
    labels: fts.dates,
    datasets: [{
      label: currentStatMeta.value.label,
      data: fts.values,
      borderColor: primaryColor,
      pointStyle: 'rect' as const,
      pointRadius: fts.values.length > 150 ? 0 : 3,
      pointHoverRadius: 6,
      pointBackgroundColor: primaryColor,
      pointBorderColor: primaryColor,
      borderWidth: 2
    }]
  }
})

const chartOptions = computed(() => {
  const ts = store.matchTimeSeries
  const meta = currentStatMeta.value

  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index' as const,
      intersect: false,
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: 'rgba(0,0,0,0.85)',
        titleColor: '#fff',
        bodyColor: '#ccc',
        borderColor: 'rgba(255,255,255,0.1)',
        borderWidth: 1,
        padding: 12,
        cornerRadius: 8,
        displayColors: false,
        callbacks: {
          title: (items: any[]) => {
            if (!items.length || !filteredTimeSeries.value) return ''
            const idx = items[0].dataIndex
            const fts = filteredTimeSeries.value
            return `${fts.dates[idx]} vs ${fts.opponents[idx]}`
          },
          label: (item: any) => {
            const val = item.parsed.y
            return `${meta.label}: ${val.toFixed(meta.decimals)}${meta.unit}`
          }
        }
      }
    },
    scales: {
      x: {
        grid: { color: 'rgba(255,255,255,0.05)' },
        ticks: {
          color: 'rgba(255,255,255,0.5)',
          maxRotation: 45,
          maxTicksLimit: 15,
          font: { size: 11 }
        }
      },
      y: {
        grid: { color: 'rgba(255,255,255,0.05)' },
        ticks: {
          color: 'rgba(255,255,255,0.5)',
          font: { size: 11 },
          callback: (value: number) => {
            if (meta.unit === '%') return `${value.toFixed(0)}%`
            return value.toFixed(0)
          }
        }
      }
    }
  }
})

// Summary stats for selected metric
const summaryStats = computed(() => {
  const fts = filteredTimeSeries.value
  if (!fts || !fts.values.length) return null

  const values = fts.values
  const avg = values.reduce((a, b) => a + b, 0) / values.length
  const max = Math.max(...values)

  const format = (value: number) => value.toFixed(currentStatMeta.value.decimals) + currentStatMeta.value.unit
  return [
    { label: 'Latest', value: format(values[values.length - 1]) },
    { label: 'Average', value: format(avg) },
    { label: 'Highest', value: format(max) },
  ]
})
</script>

<template>
  <div class="perf-overview">
    <div class="perf-controls">
      <select v-model="selectedStat" class="stat-select" aria-label="Statistic">
        <optgroup v-for="group in statOptions" :key="group.group" :label="group.group">
          <option v-for="item in group.items" :key="item.key" :value="item.key">
            {{ item.label }}
          </option>
        </optgroup>
      </select>
      <div class="seg" role="group" aria-label="Period">
        <button
          v-for="tr in timeRanges"
          :key="tr.value"
          type="button"
          :aria-pressed="selectedTimeRange === tr.value"
          @click="selectedTimeRange = tr.value"
        >
          {{ tr.label }}
        </button>
      </div>
    </div>

    <dl v-if="summaryStats" class="summary">
      <div v-for="figure in summaryStats" :key="figure.label">
        <dt>{{ figure.label }}</dt>
        <dd>{{ figure.value }}</dd>
      </div>
    </dl>

    <!-- Chart -->
    <div v-if="chartData" class="chart-wrapper">
      <Line :data="chartData" :options="chartOptions" />
    </div>
    <div v-else class="no-data">
      <p>No matches with these filters.</p>
    </div>
  </div>
</template>

<style scoped>
.perf-overview {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.perf-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
}

.stat-select {
  min-width: 260px;
  min-height: 40px;
  padding: 0 var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg-primary);
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  cursor: pointer;
}

.summary {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3) var(--space-12);
}

.summary dt {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.summary dd {
  margin: 0;
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-bold);
  font-variant-numeric: tabular-nums;
}

.chart-wrapper {
  height: 350px;
}

.no-data {
  padding: var(--space-8);
  text-align: center;
  color: var(--color-text-muted);
}

@media (max-width: 640px) {
  .stat-select {
    width: 100%;
  }

  .chart-wrapper {
    height: 260px;
  }
}
</style>
