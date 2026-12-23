<script setup lang="ts">
import { computed, watch } from 'vue'
import { Pause, Play } from 'lucide-vue-next'
import MatchCard from '@/components/scores/MatchCard.vue'
import { useScoresStore, type MatchRef } from '@/stores/scores'
import LiveCourt from './LiveCourt.vue'
import { useFeaturedMatch } from './useFeaturedMatch'

/** The live match on court, or null. Set it to put another one there. */
const onCourt = defineModel<string | null>({ default: null })
const emit = defineEmits<{
  'select-player': [payload: { name: string; elo: number }]
  'open-match-detail': [match: MatchRef]
}>()

const store = useScoresStore()
const { match, replay, isReplay, isFinal, paused, loading, pick, togglePause } = useFeaturedMatch()

const liveId = computed(() => (isReplay.value ? null : match.value?.match_id ?? null))
watch(onCourt, (id) => { if (id && id !== liveId.value) pick(id) })
watch(liveId, (id) => { onCourt.value = id }, { immediate: true })

function openMatchDetail(detail: MatchRef) {
  emit('open-match-detail', isReplay.value ? { ...detail, matchId: replay.value!.result.match_id } : detail)
}
</script>

<template>
  <section class="court-stage" tabindex="-1" :aria-label="match ? `On court: ${match.match_name}` : 'Featured match'">
    <LiveCourt class="court" :match="match" :loading="loading" :message="isFinal && replay?.result.winner ? `${replay.result.winner} won` : ''" />
    <div class="scorecard">
      <MatchCard
        v-if="match"
        :key="match.match_id"
        :server="match"
        :status="isReplay ? (isFinal ? 'Final' : 'Replay') : ''"
        @select-player="emit('select-player', $event)"
        @open-match-detail="openMatchDetail"
      />
      <p v-if="isReplay" class="stage-note">
        No live matches right now. This is the last one with a point log.
        <button type="button" class="btn btn-secondary btn-sm" @click="togglePause">
          <component :is="paused ? Play : Pause" :size="14" aria-hidden="true" />{{ paused ? 'Play' : 'Pause' }}
        </button>
      </p>
      <p v-else-if="loading" class="stage-note">Loading matches…</p>
      <p v-else-if="!match && store.fetchedAt" class="stage-note">No live matches right now.</p>
    </div>
  </section>
</template>

<style scoped>
/* The heights are fixed from the prerendered page on, so nothing moves when the court arrives. */
.court-stage {
  display: grid;
  grid-template-columns: 380px minmax(0, 1fr);
  min-height: 324px;
  overflow: hidden;
  /* A faint light behind the court: it is the lit thing in the room */
  background: radial-gradient(60% 75% at 68% 50%, color-mix(in srgb, var(--color-brand-live) 8%, transparent), transparent) no-repeat, var(--color-surface);
  box-shadow: 0 0 0 1px var(--color-border);
  border-radius: var(--radius-lg);
  scroll-margin-top: 76px; /* the sticky header */
}

.court {
  grid-area: 1 / 2;
  min-height: 300px;
}

.scorecard {
  grid-area: 1 / 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: var(--space-2);
  min-width: 0;
  padding: var(--space-2) 0 var(--space-2) var(--space-2);
}

.court-stage .scorecard :deep(.match-card) {
  background: transparent;
  box-shadow: none;
}

@media (min-width: 961px) {
  .scorecard {
    border-right: 1px solid var(--color-border);
  }
}

.stage-note {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: 0 var(--space-4) var(--space-3);
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.stage-note .btn {
  flex: none;
}

/* On phones the score comes first and the court goes under it. */
@media (max-width: 960px) {
  .court-stage {
    grid-template: minmax(246px, auto) 190px / minmax(0, 1fr);
    min-height: 436px;
  }

  .scorecard {
    padding: 0;
  }

  .court {
    grid-area: 2 / 1;
    min-height: 0;
  }
}

/* Every pixel here pushes the other matches down, so the card packs into fewer lines. */
@media (max-width: 768px) {
  .court-stage {
    grid-template-rows: minmax(207px, auto) 152px;
    min-height: 359px;
  }

  .court-stage .scorecard :deep(.match-card) {
    gap: var(--space-2);
    padding-bottom: 0;
  }

  .scorecard :deep(.player-row) {
    min-height: 42px;
  }

  /* 51% ━━━━━ 49% on one line */
  .scorecard :deep(.win-probability-container) {
    margin-top: 0;
  }

  .scorecard :deep(.win-probability-trigger) {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: 28px;
  }

  .scorecard :deep(.win-probability-bar) {
    flex: 1;
  }

  .scorecard :deep(.win-probability-labels) {
    display: contents;
  }

  .scorecard :deep(.win-probability-label:first-child) {
    order: -1;
  }

  /* Without "Singles" the rest fits beside the game log button. Doubles show four names anyway. */
  .scorecard :deep(.footer-tag:first-child) {
    display: none;
  }

  .scorecard :deep(.footer-tag:nth-child(2)::before) {
    content: none;
  }
}

@media (max-width: 374px) {
  .scorecard :deep(.footer-tag) {
    font-size: var(--font-size-xs);
  }
}
</style>
