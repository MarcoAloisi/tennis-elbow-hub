<script setup lang="ts">
import { RouterLink } from 'vue-router'
import tourData from '@/data/onlineTours.json'
import HomeSection from './HomeSection.vue'

const { tours } = tourData
</script>

<template>
  <HomeSection title="Online tours" to="/online-tours" link="How to join">
    <ul class="tours">
      <li v-for="(tour, key) in tours" :key="key">
        <RouterLink :to="`/online-tours/${key}`">
          <img :src="tour.logo" alt="" width="48" height="48" loading="lazy" />
          <span><b>{{ tour.name }}</b>{{ tour.description }}</span>
        </RouterLink>
      </li>
    </ul>
  </HomeSection>
</template>

<style scoped>
.tours {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
  gap: var(--gap-block);
}

.tours a {
  display: flex;
  align-items: center;
  gap: var(--gap-group);
  height: 100%;
  padding: var(--pad-card);
  background: var(--color-surface);
  border-radius: var(--radius-lg);
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.tours a:hover {
  background: var(--color-bg-secondary);
}

.tours img {
  flex: none;
  object-fit: contain;
  border-radius: var(--radius-md);
}

.tours b {
  display: block;
  font-size: var(--font-size-base);
  color: var(--color-text-primary);
}
</style>
