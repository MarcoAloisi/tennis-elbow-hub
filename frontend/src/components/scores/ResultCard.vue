<script setup lang="ts">
import { computed } from 'vue'
import { surfaceLabel } from '@/utils/surface'
import GameLogButton from './GameLogButton.vue'
import type { ResultEntry } from '@/composables/useResults'
import type { MatchRef } from '@/stores/scores'

const props = defineProps<{ result: ResultEntry }>()
const emit = defineEmits<{ 'open-match-detail': [match: MatchRef] }>()

const MODS: Record<string, string> = { xkt: 'XKT', wtsl: 'WTSL', vanilla: 'Vanilla' }

// The same words as on the live cards.
const surface = computed(() => {
  const name = props.result.surface
  return name ? surfaceLabel({ surface_name: name, surface_display: name }) : ''
})

const players = computed<[string, string] | null>(() => {
  const parts = props.result.match_name.split(' vs ')
  return parts.length === 2 ? [parts[0].trim(), parts[1].trim()] : null
})

function openGameLog() {
  if (!players.value) return
  emit('open-match-detail', {
    matchId: props.result.match_id,
    player1: players.value[0],
    player2: players.value[1],
  })
}
</script>

<template>
  <div class="result-card">
    <div class="result-players">
      <template v-if="players">
        <span :class="{ winner: result.winner === players[0] }">{{ players[0] }} <small v-if="result.p1_elo">{{ result.p1_elo }}</small></span>
        <span :class="{ winner: result.winner === players[1] }">{{ players[1] }} <small v-if="result.p2_elo">{{ result.p2_elo }}</small></span>
      </template>
      <span v-else>{{ result.match_name }}</span>
    </div>
    <span class="result-score">{{ result.score }}</span>
    <span class="result-surface">{{ surface }}</span>
    <span class="result-mod">{{ MODS[result.mod ?? ''] ?? result.mod }}</span>
    <GameLogButton v-if="players" class="log-btn" :match-name="result.match_name" @click="openGameLog" />
  </div>
</template>

<style scoped>
.result-card {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 120px 130px 72px 110px;
  align-items: center;
  column-gap: var(--space-4);
  min-height: 56px;
  padding: var(--space-2) var(--space-4);
  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-secondary);
}

.result-players {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-1) var(--space-4);
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
}

.result-players .winner {
  color: var(--color-text-primary);
  font-weight: var(--font-weight-bold);
}

.result-players small {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-normal);
  color: var(--color-text-muted);
}

.result-score {
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
}

.log-btn {
  justify-self: end;
  min-height: 36px;
  padding: 0 var(--space-3);
}

/* A moved button would take the area over the card with it, and the click would miss. */
.result-card .log-btn:active {
  transform: none;
}

/* The whole result opens its log: there is nothing else to press here. */
.log-btn::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: var(--radius-lg);
}

.result-card:has(.log-btn):hover {
  background: var(--color-bg-secondary);
}

@media (max-width: 768px) {
  .result-card {
    grid-template-columns: auto auto 1fr auto;
    row-gap: var(--space-1);
    padding: var(--space-3) var(--space-4);
  }

  .result-players {
    grid-column: 1 / -1;
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
