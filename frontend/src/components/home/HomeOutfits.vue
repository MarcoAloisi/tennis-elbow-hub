<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { useOutfitsStore } from '@/stores/outfits'
import HomeSection from './HomeSection.vue'

const SHOWN = 6
const store = useOutfitsStore()
const outfits = computed(() => store.outfits.slice(0, SHOWN))
onMounted(() => store.fetchOutfits())
</script>

<template>
  <HomeSection title="Outfits" to="/outfit-gallery" :link="store.pagination.total ? `All ${store.pagination.total} outfits` : 'All outfits'">
    <p v-if="store.loaded && !outfits.length" class="empty">The outfits could not be loaded.</p>
    <ul v-else class="outfits">
      <template v-if="outfits.length">
        <li v-for="outfit in outfits" :key="outfit.id">
          <RouterLink to="/outfit-gallery">
            <img :src="outfit.image_url" alt="" loading="lazy" />
            <span>{{ outfit.title }}</span>
          </RouterLink>
        </li>
      </template>
      <li v-for="n in SHOWN" v-else :key="n" aria-hidden="true"><a><i></i><span>&nbsp;</span></a></li>
    </ul>
  </HomeSection>
</template>

<style scoped>
.outfits {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: var(--gap-group);
}

.outfits a {
  display: grid;
  gap: var(--gap-control);
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.outfits a:hover {
  color: var(--color-text-primary);
}

.outfits img,
.outfits i {
  display: block;
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  background: var(--color-surface);
  border-radius: var(--radius-lg);
}

.outfits span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.empty {
  padding: var(--pad-card);
  background: var(--color-surface);
  border-radius: var(--radius-lg);
}

@media (max-width: 768px) {
  .outfits {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
