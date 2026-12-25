<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import tourData from '@/data/onlineTours.json'
import { ArrowRight, ArrowUpRight } from 'lucide-vue-next'

const route = useRoute()

const { tours } = tourData
const currentTourKey = computed(() => route.path.includes('/wtsl') ? 'wtsl' : 'xkt')
const currentTour = computed(() => tours[currentTourKey.value])
const pages = computed(() => currentTourKey.value === 'xkt'
  ? [{ to: '/online-tours/xkt/predictions', label: 'Tournament predictions' }, { to: '/guides?filter=xkt', label: 'XKT guides' }]
  : [{ to: '/tour-logs', label: 'Match logs and player statistics' }, { to: '/guides?filter=wtsl', label: 'WTSL guides' }])
</script>

<template>
  <div class="online-tours-view">
    <h1>Online tours</h1>

    <nav class="seg tour-tabs" aria-label="Tours">
      <RouterLink
        v-for="(tour, key) in tours"
        :key="key"
        :to="`/online-tours/${key}`"
        :aria-current="currentTourKey === key ? 'page' : undefined"
      >
        <img :src="tour.logo" alt="" width="28" height="28" class="tab-logo" />
        {{ tour.name }}
      </RouterLink>
    </nav>

    <p class="tour-description">{{ currentTour.description }}</p>
    <a :href="currentTour.discord" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-lg">
      <svg viewBox="0 -28.5 256 256" width="20" height="20" fill="currentColor" aria-hidden="true">
            <path d="M216.856 16.597A208.502 208.502 0 00164.042 0c-2.275 4.113-4.933 9.645-6.766 14.046-19.692-2.961-39.203-2.961-58.533 0-1.832-4.4-4.55-9.933-6.846-14.046a207.809 207.809 0 00-52.855 16.638C5.618 67.147-3.443 116.4 1.087 164.956c22.169 16.555 43.653 26.612 64.775 33.193A161.094 161.094 0 0079.735 175.3a136.413 136.413 0 01-21.846-10.632 108.636 108.636 0 005.356-4.237c42.122 19.702 87.89 19.702 129.51 0a131.66 131.66 0 005.355 4.237 136.07 136.07 0 01-21.886 10.653c4.006 8.02 8.638 15.67 13.873 22.848 21.142-6.58 42.646-16.637 64.815-33.213 5.316-56.288-9.08-105.09-38.056-148.36zM85.474 135.095c-12.645 0-23.015-11.805-23.015-26.18s10.149-26.2 23.015-26.2c12.867 0 23.236 11.804 23.015 26.2.02 14.375-10.148 26.18-23.015 26.18zm85.051 0c-12.645 0-23.015-11.805-23.015-26.18s10.148-26.2 23.015-26.2c12.867 0 23.236 11.804 23.015 26.2 0 14.375-10.148 26.18-23.015 26.18z" />
          </svg>
      Join the tour on Discord
    </a>

    <section>
      <h2>Game settings</h2>
      <dl class="tour-settings">
        <div v-for="setting in currentTour.settings" :key="setting.label">
          <dt>{{ setting.label }}</dt>
          <dd>{{ setting.value }}</dd>
        </div>
      </dl>
    </section>

    <section>
      <h2>Links</h2>
      <ul class="tour-links">
        <li v-for="page in pages" :key="page.to">
          <RouterLink :to="page.to">{{ page.label }}<ArrowRight :size="16" aria-hidden="true" /></RouterLink>
        </li>
        <li v-for="link in currentTour.links" :key="link.url">
          <a :href="link.url" target="_blank" rel="noopener noreferrer">{{ link.label }}<ArrowUpRight :size="16" aria-hidden="true" /></a>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.online-tours-view {
  min-height: 100%;
}

.online-tours-view section {
  margin-top: var(--gap-section);
}

.tour-tabs {
  margin-top: var(--space-4);
}

.tab-logo {
  width: 28px;
  height: 28px;
  object-fit: contain;
  border-radius: var(--radius-sm);
}

.tour-description {
  max-width: 65ch;
  margin: var(--space-6) 0 var(--space-4);
  color: var(--color-text-secondary);
}

.tour-settings {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4) var(--space-12);
  margin-top: var(--space-4);
}

.tour-settings dt {
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}

.tour-settings dd {
  margin: 0;
  font-weight: var(--font-weight-semibold);
}

.tour-links {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: var(--space-6);
  margin-top: var(--space-2);
}

.tour-links a {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  min-height: 48px;
  border-bottom: 1px solid var(--color-border);
  color: var(--color-text-primary);
  font-weight: var(--font-weight-medium);
}

.tour-links a:hover {
  color: var(--color-accent-hover);
}

.tour-links .lucide {
  color: var(--color-text-muted);
}

@media (max-width: 640px) {
  .online-tours-view .btn {
    width: 100%;
  }

  .tour-links {
    grid-template-columns: 1fr;
  }
}
</style>
