<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useScoresStore } from '@/stores/scores'
import HomeSection from './HomeSection.vue'

const ROWS = 5
const store = useScoresStore()
const asked = ref(false)
const players = computed(() => store.topPlayers.slice(0, ROWS))
onMounted(async () => {
  await store.fetchTopPlayers()
  asked.value = true
})
</script>

<template>
  <HomeSection title="Most active this month">
    <ol v-if="players.length || !asked" class="players" :aria-busy="!players.length">
      <template v-if="players.length">
        <li v-for="player in players" :key="player.name">
          <span class="name">{{ player.name }} <small>{{ player.latest_elo }}</small></span>
          <span>{{ player.matches }} matches</span>
        </li>
      </template>
      <li v-for="n in ROWS" v-else :key="n" aria-hidden="true"></li>
    </ol>
    <p v-else class="empty">The players could not be loaded.</p>
  </HomeSection>
</template>

<style scoped>
.players {
  display: grid;
  gap: 2px;
  overflow: hidden;
  border-radius: var(--radius-lg);
}

.players li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--gap-group);
  min-height: 51px;
  padding: 0 var(--pad-card);
  background: var(--color-surface);
  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-secondary);
}

.name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
}

.name small {
  margin-left: var(--space-1);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-normal);
  color: var(--color-text-secondary);
}

.empty {
  padding: var(--pad-card);
  background: var(--color-surface);
  border-radius: var(--radius-lg);
}
</style>
