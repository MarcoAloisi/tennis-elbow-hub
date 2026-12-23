<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import tourData from '@/data/onlineTours.json'
import { useTourLogsStore } from '@/stores/tourLogs'
import { ArrowRight, ArrowUpRight } from 'lucide-vue-next'

const route = useRoute()
const tourLogsStore = useTourLogsStore()

// Get current tour from route
const currentTourKey = computed(() => {
  return route.path.includes('/wtsl') ? 'wtsl' : 'xkt'
})

const currentTour = computed(() => tourData.tours[currentTourKey.value])

// Get tour data for tabs
const xktTour = tourData.tours.xkt
const wtslTour = tourData.tours.wtsl

// Fetch tour logs data when on WTSL tab (for latest date display)
onMounted(() => {
  if (currentTourKey.value === 'wtsl') {
    tourLogsStore.fetchData()
  }
})

watch(currentTourKey, (newKey) => {
  if (newKey === 'wtsl' && !tourLogsStore.data.length) {
    tourLogsStore.fetchData()
  }
})
</script>

<template>
  <div class="online-tours-view">
    <!-- Header -->
    <div class="page-header">
      <h1>Online Tours</h1>
      <p class="page-lead">
        Tennis Elbow 4 has two main competitive online tours: <strong>XKT</strong> and <strong>WTSL</strong>. 
        Each tour follows specific rules and settings for fair competitive play. 
        Select a tour below to learn more and find registration links.
      </p>
    </div>

    <!-- Sub-tabs -->
    <nav class="seg tour-tabs" aria-label="Tours">
      <RouterLink 
        to="/online-tours/xkt" 
        :aria-current="currentTourKey === 'xkt' ? 'page' : undefined"
      >
        <img :src="xktTour.logo" :alt="xktTour.name" width="28" height="28" loading="lazy" class="tab-logo" />
        XKT Tour
      </RouterLink>
      <RouterLink
        to="/online-tours/wtsl"
        :aria-current="currentTourKey === 'wtsl' ? 'page' : undefined"
      >
        <img :src="wtslTour.logo" :alt="wtslTour.name" width="28" height="28" loading="lazy" class="tab-logo" />
        WTSL Tour
      </RouterLink>
    </nav>

    <!-- Tour Content -->
    <div class="tour-content">
      <div class="tour-header">
        <img :src="currentTour.logo" :alt="currentTour.name" width="48" height="48" fetchpriority="high" class="tour-logo" />
        <h2>{{ currentTour.name }}</h2>
      </div>
      <p class="tour-description">{{ currentTour.description }}</p>

      <!-- The one thing to do here: join the tour -->
      <section class="tour-block tour-join">
        <div>
          <h3>Join Discord</h3>
          <p>{{ currentTour.discord.label }}. Join the community on Discord.</p>
        </div>
        <a :href="currentTour.discord.url" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-lg">
          <svg viewBox="0 -28.5 256 256" width="20" height="20" fill="currentColor" aria-hidden="true">
            <path d="M216.856 16.597A208.502 208.502 0 00164.042 0c-2.275 4.113-4.933 9.645-6.766 14.046-19.692-2.961-39.203-2.961-58.533 0-1.832-4.4-4.55-9.933-6.846-14.046a207.809 207.809 0 00-52.855 16.638C5.618 67.147-3.443 116.4 1.087 164.956c22.169 16.555 43.653 26.612 64.775 33.193A161.094 161.094 0 0079.735 175.3a136.413 136.413 0 01-21.846-10.632 108.636 108.636 0 005.356-4.237c42.122 19.702 87.89 19.702 129.51 0a131.66 131.66 0 005.355 4.237 136.07 136.07 0 01-21.886 10.653c4.006 8.02 8.638 15.67 13.873 22.848 21.142-6.58 42.646-16.637 64.815-33.213 5.316-56.288-9.08-105.09-38.056-148.36zM85.474 135.095c-12.645 0-23.015-11.805-23.015-26.18s10.149-26.2 23.015-26.2c12.867 0 23.236 11.804 23.015 26.2.02 14.375-10.148 26.18-23.015 26.18zm85.051 0c-12.645 0-23.015-11.805-23.015-26.18s10.148-26.2 23.015-26.2c12.867 0 23.236 11.804 23.015 26.2 0 14.375-10.148 26.18-23.015 26.18z" />
          </svg>
          Join tour
        </a>
      </section>

      <section class="tour-block">
        <h3>Tour Settings</h3>
        <dl class="tour-settings">
          <div v-for="setting in currentTour.settings" :key="setting.label">
            <dt>{{ setting.label }}</dt>
            <dd>{{ setting.value }}</dd>
          </div>
        </dl>
      </section>

      <!-- Pages of this site -->
      <div class="tour-pages">
        <RouterLink v-if="currentTourKey === 'wtsl'" to="/tour-logs" class="card card-hover tour-page">
          <h3>Tour Statistics</h3>
          <p><strong>Tour Logs & Player Stats.</strong> View match history and detailed statistics</p>
          <ArrowRight :size="16" aria-hidden="true" />
        </RouterLink>
        <RouterLink v-if="currentTourKey === 'xkt'" to="/online-tours/xkt/predictions" class="card card-hover tour-page">
          <h3>Tournament Predictions</h3>
          <p><strong>Predict the Draw.</strong> Pick match winners, score exact results, win the podium</p>
          <ArrowRight :size="16" aria-hidden="true" />
        </RouterLink>
        <RouterLink :to="`/guides?filter=${currentTourKey}`" class="card card-hover tour-page">
          <h3>Getting Started</h3>
          <p><strong>Watch Setup Guide.</strong> Learn how to play {{ currentTour.name }} online</p>
          <ArrowRight :size="16" aria-hidden="true" />
        </RouterLink>
        <div v-if="currentTourKey === 'xkt'" class="card tour-page">
          <h3>Build Analyzer</h3>
          <p><strong>Work in progress.</strong> Analyze XKT player builds — coming soon.</p>
        </div>
      </div>

      <!-- Other sites -->
      <section class="tour-block">
        <h3>Quick Links</h3>
        <ul class="tour-links">
          <li v-for="link in currentTour.links" :key="link.url">
            <a :href="link.url" target="_blank" rel="noopener noreferrer">
              {{ link.label }}
              <ArrowUpRight :size="16" aria-hidden="true" />
            </a>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<style scoped>
.online-tours-view {
  min-height: 100%;
}

.page-header {
  margin-bottom: var(--space-6);
}

.tour-tabs {
  margin-bottom: var(--space-6);
}

.tab-logo {
  width: 28px;
  height: 28px;
  object-fit: contain;
  border-radius: var(--radius-sm);
}

.tour-content {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
}

.tour-header {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.tour-logo {
  width: 48px;
  height: 48px;
  object-fit: contain;
  border-radius: var(--radius-md);
}

.tour-description {
  max-width: 65ch;
  margin-top: calc(var(--space-2) * -1);
  color: var(--color-text-secondary);
}

/* Blocks sit on the page: one surface each, never a card inside a card */
.tour-block {
  padding: var(--space-6);
  background: var(--color-bg-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.tour-join {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
}

.tour-join p {
  margin-top: var(--space-1);
  color: var(--color-text-secondary);
}

.tour-settings {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--space-4);
  margin-top: var(--space-4);
}

.tour-settings dt {
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}

.tour-settings dd {
  margin: 0;
  color: var(--color-text-primary);
  font-weight: var(--font-weight-semibold);
}

.tour-pages {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: var(--space-4);
}

.tour-page {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  column-gap: var(--space-4);
  align-content: start;
  align-items: center;
  color: inherit;
}

.tour-page p {
  grid-row: 2;
  margin-top: var(--space-1);
  color: var(--color-text-secondary);
}

.tour-page strong {
  color: var(--color-text-primary);
  font-weight: var(--font-weight-medium);
}

.tour-page .lucide {
  grid-area: 1 / 2 / 3 / 3;
  color: var(--color-text-muted);
}

.tour-links {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: var(--space-8);
  margin-top: var(--space-2);
  padding: 0;
  list-style: none;
}

.tour-links a {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  min-height: 48px;
  border-top: 1px solid var(--color-border);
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
  .tour-block,
  .tour-page {
    padding: var(--space-4);
  }

  .tour-join .btn {
    width: 100%;
  }

  .tour-settings {
    grid-template-columns: repeat(2, 1fr);
  }

  .tour-links {
    grid-template-columns: 1fr;
  }
}
</style>
