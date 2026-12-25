<script setup lang="ts">
import { onMounted, watch } from 'vue'
import CourtAssembly from '@/components/court/CourtAssembly.vue'
import HomeAbout from '@/components/home/HomeAbout.vue'
import HomeGuides from '@/components/home/HomeGuides.vue'
import HomeHero from '@/components/home/HomeHero.vue'
import HomeOutfits from '@/components/home/HomeOutfits.vue'
import HomeTours from '@/components/home/HomeTours.vue'
import MatchBoard from '@/components/home/MatchBoard.vue'
import TopPlayers from '@/components/home/TopPlayers.vue'
import { useWebSocket } from '@/composables/useWebSocket'
import { wsUrl } from '@/config/api'
import { useScoresStore } from '@/stores/scores'

const store = useScoresStore()
const { data } = useWebSocket(wsUrl('/api/scores/ws'))
watch(data, (payload) => { if (payload) store.updateFromWebSocket(payload) })
// Fetched on the client only, so the prerendered page ships without a stale board.
onMounted(() => store.fetchScores())
</script>

<template>
  <div class="home">
    <!-- The court builds itself beside this column. What it needs to scroll past is the content, not empty space. -->
    <div class="track">
      <HomeHero class="hero" />
      <CourtAssembly />
      <div class="column">
        <MatchBoard />
        <TopPlayers />
      </div>
    </div>
    <HomeGuides />
    <HomeOutfits />
    <HomeTours />
    <HomeAbout />
  </div>
</template>

<style scoped>
.home,
.column {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--gap-section);
}

.hero {
  padding: var(--gap-section) 0;
}

@media (min-width: 1025px) {
  .track {
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
    grid-template-rows: auto 1fr;
    column-gap: var(--gap-block);
  }

  .hero {
    grid-area: 1 / 1;
  }

  .court-assembly {
    grid-area: 1 / 2 / span 2;
  }

  .column {
    grid-area: 2 / 1;
  }
}

@media (max-width: 1024px) {
  .hero {
    padding: 0 0 var(--gap-block);
  }

  .column {
    margin-top: var(--gap-block);
  }
}
</style>
