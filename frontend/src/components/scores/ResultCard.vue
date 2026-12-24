<script setup lang="ts">
import { computed } from 'vue'
import GameLogButton from './GameLogButton.vue'
import type { ResultEntry } from '@/composables/useResults'
import type { MatchRef } from '@/stores/scores'

const props = defineProps<{ result: ResultEntry }>()
const emit = defineEmits<{ 'open-match-detail': [match: MatchRef] }>()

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
        <span :class="{ winner: result.winner === players[0] }">{{ players[0] }}</span>
        <span class="vs">vs</span>
        <span :class="{ winner: result.winner === players[1] }">{{ players[1] }}</span>
      </template>
      <span v-else>{{ result.match_name }}</span>
    </div>

    <div class="result-meta">
      <span v-if="result.score" class="result-score">{{ result.score }}</span>
      <span v-if="result.surface" class="footer-tag">{{ result.surface }}</span>
      <span v-if="result.mod" class="footer-tag mod-tag">{{ result.mod }}</span>
      <span v-if="result.p1_elo || result.p2_elo" class="footer-tag">
        {{ result.p1_elo ?? '?' }} / {{ result.p2_elo ?? '?' }}
      </span>
      <GameLogButton v-if="players" class="log-btn" :match-name="result.match_name" @click="openGameLog" />
    </div>
  </div>
</template>

<style scoped>
.result-card {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
}

.result-players {
  display: flex;
  flex-wrap: wrap;
  min-width: 0;
  overflow-wrap: anywhere;
  align-items: center;
  gap: var(--space-2);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-secondary);
}

.result-players .winner {
  color: var(--color-text-primary);
  font-weight: var(--font-weight-bold);
}

.vs {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  font-weight: var(--font-weight-normal);
  text-transform: uppercase;
}

.result-meta {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.result-score {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-secondary);
}

.footer-tag {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  background: var(--color-bg-secondary);
  padding: 2px var(--space-2);
  border-radius: var(--radius-sm);
  font-weight: var(--font-weight-semibold);
}

.mod-tag {
  color: var(--color-text-primary);
  text-transform: uppercase;
}

.log-btn {
  min-height: 32px;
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
  border-color: var(--color-border-hover);
}
</style>
