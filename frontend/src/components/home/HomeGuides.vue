<script setup lang="ts">
import { computed, onMounted, onServerPrefetch } from 'vue'
import GuideCard from '@/components/guides/GuideCard.vue'
import { useGuidesStore } from '@/stores/guides'
import HomeSection from './HomeSection.vue'

const store = useGuidesStore()
const guides = computed(() => store.guides.slice(0, 3))

// Baked into the prerendered page, and refreshed in the browser for guides newer than the build.
onServerPrefetch(() => store.fetchGuides())
onMounted(() => store.fetchGuides())
</script>

<template>
  <HomeSection v-if="guides.length" title="Guides" to="/guides" link="All guides">
    <div class="guides">
      <GuideCard v-for="guide in guides" :key="guide.id" :guide="guide" />
    </div>
  </HomeSection>
</template>

<style scoped>
.guides {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--gap-block);
}

/* Editing stays on the Guides page. */
.guides :deep(.admin-actions) {
  display: none;
}

/* On phones the picture goes beside the title: three stacked cards took more than a whole screen. */
@media (max-width: 768px) {
  .guides {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--gap-control);
  }

  .guides :deep(.guide-card) {
    display: grid;
    grid-template-columns: 128px minmax(0, 1fr);
    align-items: center;
  }

  .guides :deep(.guide-info) {
    padding: var(--gap-control) var(--pad-card);
  }

  .guides :deep(.guide-title) {
    margin: 0;
    font-size: var(--font-size-base);
  }

  .guides :deep(:is(.guide-description, .guide-meta, .play-overlay)) {
    display: none;
  }
}
</style>
