<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import tourData from '@/data/onlineTours.json'
import { useTourLogsStore } from '@/stores/tourLogs'
import { ChartNoAxesCombined, Gamepad2, Film, MousePointerClick, Globe, Video, Trophy, Wrench } from 'lucide-vue-next'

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
      <div class="tour-card">
        <!-- Tour Header -->
        <div class="tour-header">
          <img :src="currentTour.logo" :alt="currentTour.name" width="48" height="48" fetchpriority="high" class="tour-logo" />
          <h2>{{ currentTour.name }}</h2>
        </div>

        <!-- Description -->
        <p class="tour-description">{{ currentTour.description }}</p>

        <!-- Settings -->
        <div class="tour-settings">
          <h3>Tour Settings</h3>
          <div class="settings-grid">
            <div 
              v-for="setting in currentTour.settings" 
              :key="setting.label"
              class="setting-item"
            >
              <span class="setting-label">{{ setting.label }}</span>
              <span class="setting-value">{{ setting.value }}</span>
            </div>
          </div>
        </div>

        <!-- Discord Join Section -->
        <div class="discord-section">
          <h3>
            <svg class="discord-header-logo" viewBox="0 -28.5 256 256" xmlns="http://www.w3.org/2000/svg">
              <path d="M216.856 16.597A208.502 208.502 0 00164.042 0c-2.275 4.113-4.933 9.645-6.766 14.046-19.692-2.961-39.203-2.961-58.533 0-1.832-4.4-4.55-9.933-6.846-14.046a207.809 207.809 0 00-52.855 16.638C5.618 67.147-3.443 116.4 1.087 164.956c22.169 16.555 43.653 26.612 64.775 33.193A161.094 161.094 0 0079.735 175.3a136.413 136.413 0 01-21.846-10.632 108.636 108.636 0 005.356-4.237c42.122 19.702 87.89 19.702 129.51 0a131.66 131.66 0 005.355 4.237 136.07 136.07 0 01-21.886 10.653c4.006 8.02 8.638 15.67 13.873 22.848 21.142-6.58 42.646-16.637 64.815-33.213 5.316-56.288-9.08-105.09-38.056-148.36zM85.474 135.095c-12.645 0-23.015-11.805-23.015-26.18s10.149-26.2 23.015-26.2c12.867 0 23.236 11.804 23.015 26.2.02 14.375-10.148 26.18-23.015 26.18zm85.051 0c-12.645 0-23.015-11.805-23.015-26.18s10.148-26.2 23.015-26.2c12.867 0 23.236 11.804 23.015 26.2 0 14.375-10.148 26.18-23.015 26.18z" fill="#5865F2"/>
            </svg>
            Join Discord
          </h3>
          <div class="discord-grid">
            <template v-for="(link, key) in currentTour.links" :key="'discord-' + key">
              <a 
                v-if="link.icon.startsWith('/') && key !== 'discordXKT' && key !== 'main' && key !== 'youtube'"
                :href="link.url"
                target="_blank"
                rel="noopener noreferrer"
                class="discord-card"
              >
                <div class="discord-badge">JOIN TOUR</div>
                <img
                  :src="link.icon"
                  :alt="link.label"
                  width="56"
                  height="56"
                  loading="lazy"
                  class="discord-icon"
                />
                <div class="discord-content">
                  <span class="discord-label">{{ link.label }}</span>
                  <span class="discord-sublabel">Join the community on Discord</span>
                </div>
                <svg class="discord-logo-arrow" viewBox="0 -28.5 256 256" xmlns="http://www.w3.org/2000/svg">
                  <path d="M216.856 16.597A208.502 208.502 0 00164.042 0c-2.275 4.113-4.933 9.645-6.766 14.046-19.692-2.961-39.203-2.961-58.533 0-1.832-4.4-4.55-9.933-6.846-14.046a207.809 207.809 0 00-52.855 16.638C5.618 67.147-3.443 116.4 1.087 164.956c22.169 16.555 43.653 26.612 64.775 33.193A161.094 161.094 0 0079.735 175.3a136.413 136.413 0 01-21.846-10.632 108.636 108.636 0 005.356-4.237c42.122 19.702 87.89 19.702 129.51 0a131.66 131.66 0 005.355 4.237 136.07 136.07 0 01-21.886 10.653c4.006 8.02 8.638 15.67 13.873 22.848 21.142-6.58 42.646-16.637 64.815-33.213 5.316-56.288-9.08-105.09-38.056-148.36zM85.474 135.095c-12.645 0-23.015-11.805-23.015-26.18s10.149-26.2 23.015-26.2c12.867 0 23.236 11.804 23.015 26.2.02 14.375-10.148 26.18-23.015 26.18zm85.051 0c-12.645 0-23.015-11.805-23.015-26.18s10.148-26.2 23.015-26.2c12.867 0 23.236 11.804 23.015 26.2 0 14.375-10.148 26.18-23.015 26.18z" fill="currentColor"/>
                </svg>
              </a>
            </template>
          </div>
        </div>

        <!-- Quick Links -->
        <div class="tour-links">
          <h3>Quick Links</h3>
          <div class="links-grid">
            <template v-for="(link, key) in currentTour.links" :key="key">
              <a 
                v-if="!link.icon.startsWith('/') || key === 'discordXKT' || key === 'main' || key === 'youtube'"
                :href="link.url"
                target="_blank"
                rel="noopener noreferrer"
                class="link-card"
              >
                <img
                  v-if="link.icon.startsWith('/')"
                  :src="link.icon"
                  alt=""
                  width="24"
                  height="24"
                  loading="lazy"
                  class="link-icon-img"
                />
                <span v-else class="link-icon-wrapper" :class="'mod-' + link.icon">
                  <Gamepad2 v-if="link.icon === '🎮'" :size="24" stroke-width="2.5" />
                  <Globe v-else-if="link.icon === '🌐'" :size="24" stroke-width="2.5" />
                  <Video v-else-if="link.icon === '📺'" :size="24" stroke-width="2.5" />
                  <MousePointerClick v-else :size="24" stroke-width="2.5" />
                </span>
                <span class="link-label">{{ link.label }}</span>
                <span class="link-arrow">→</span>
              </a>
            </template>
          </div>

          <!-- Tour Logs Link (WTSL only) -->
          <div v-if="currentTourKey === 'wtsl'" class="tour-stats-section">
            <h3>Tour Statistics</h3>
            <RouterLink
              to="/tour-logs"
              class="link-card tour-logs-highlight"
            >
              <span class="link-icon-wrapper mod-stats"><ChartNoAxesCombined :size="24" stroke-width="2.5" /></span>
              <div class="tour-logs-content">
                <span class="link-label">Tour Logs & Player Stats</span>
                <span class="link-sublabel">View match history and detailed statistics</span>
              </div>
              <span class="link-arrow">→</span>
            </RouterLink>
          </div>

          <!-- Tournament Predictions Link (XKT only) -->
          <div v-if="currentTourKey === 'xkt'" class="tour-stats-section">
            <h3>Tournament Predictions</h3>
            <RouterLink
              to="/online-tours/xkt/predictions"
              class="link-card tour-predictions-highlight"
            >
              <span class="link-icon-wrapper mod-predictions">
                <Trophy :size="24" stroke-width="2.5" />
              </span>
              <div class="tour-logs-content">
                <span class="link-label">Predict the Draw</span>
                <span class="link-sublabel">Pick match winners, score exact results, win the podium</span>
              </div>
              <span class="link-arrow">→</span>
            </RouterLink>
          </div>

          <!-- Build Analyzer WIP (XKT only) -->
          <div v-if="currentTourKey === 'xkt'" class="tour-stats-section">
            <h3>Build Analyzer</h3>
            <div class="link-card wip-card">
              <span class="link-icon-wrapper mod-build">
                <Wrench :size="24" stroke-width="2.5" />
              </span>
              <div class="tour-logs-content">
                <span class="link-label">
                  Build Analyzer
                  <span class="wip-badge">Work in Progress</span>
                </span>
                <span class="link-sublabel">Analyze XKT player builds — coming soon.</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Guide Video Link -->
        <div class="tour-guide">
          <h3>Getting Started</h3>
          <RouterLink 
            :to="`/guides?filter=${currentTourKey}`" 
            class="guide-link"
          >
            <span class="guide-icon-wrapper"><Film :size="28" stroke-width="2.5" /></span>
            <div class="guide-content">
              <span class="guide-title">Watch Setup Guide</span>
              <span class="guide-subtitle">Learn how to play {{ currentTour.name }} online</span>
            </div>
            <span class="guide-arrow">→</span>
          </RouterLink>
        </div>
      </div>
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

/* Tour Tabs */

.tab-logo {
  width: 28px;
  height: 28px;
  object-fit: contain;
  border-radius: var(--radius-sm);
}

/* Tour Content */
.tour-content {
  animation: fadeIn 0.2s ease-out;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

.tour-card {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-6);
}

.tour-header {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}

.tour-logo {
  width: 48px;
  height: 48px;
  object-fit: contain;
  border-radius: var(--radius-md);
}

.tour-description {
  font-size: var(--font-size-base);
  color: var(--color-text-secondary);
  line-height: var(--line-height-relaxed);
  margin-bottom: var(--space-6);
  padding-bottom: var(--space-6);
  border-bottom: 1px solid var(--color-border);
}

/* Settings */
.tour-settings h3,
.tour-links h3 {
  margin-bottom: var(--space-4);
}

.settings-grid {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin-bottom: var(--space-6);
}

.setting-item {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  background: var(--color-bg-secondary);
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-full);
  font-size: var(--font-size-sm);
}

.setting-label {
  color: var(--color-text-secondary);
}

.setting-value {
  color: var(--color-accent);
  font-weight: var(--font-weight-semibold);
}

/* Discord Section */
.discord-section {
  margin-bottom: var(--space-6);
}

.discord-section h3 {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}

.discord-header-logo {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
}

/* Discord Join Cards - Prominent CTA */
.discord-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: var(--space-4);
  margin-bottom: var(--space-4);
}

.discord-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-8) var(--space-6);
  padding-top: var(--space-8);
  background: rgba(88, 101, 242, 0.15);
  border: 2px solid rgba(88, 101, 242, 0.4);
  border-radius: var(--radius-lg);
  transition: all var(--transition-fast);
  overflow: hidden;
  min-height: 110px;
}

.discord-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: none;
  opacity: 0;
  transition: opacity var(--transition-fast);
}

.discord-card:hover {
  background: rgba(88, 101, 242, 0.25);
  border-color: rgba(88, 101, 242, 0.7);
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(88, 101, 242, 0.2);
}

.discord-card:hover::before {
  opacity: 1;
}

.discord-badge {
  position: absolute;
  top: 0;
  right: 0;
  background: var(--color-discord);
  color: #fff;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  padding: var(--space-1) var(--space-3);
  border-radius: 0 var(--radius-lg) 0 var(--radius-md);
  letter-spacing: var(--letter-spacing-wide);
  text-transform: uppercase;
}

.discord-icon {
  width: 56px;
  height: 56px;
  object-fit: contain;
  border-radius: var(--radius-md);
  border: 2px solid rgba(88, 101, 242, 0.3);
  background: var(--color-bg-secondary);
  padding: var(--space-2);
  flex-shrink: 0;
}

.discord-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.discord-label {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
}

.discord-sublabel {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.discord-logo-arrow {
  width: 40px;
  height: 40px;
  color: var(--color-discord);
  flex-shrink: 0;
  transition: transform var(--transition-fast);
}

.discord-card:hover .discord-logo-arrow {
  transform: scale(1.15);
}

/* Regular Links */
.links-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: var(--space-3);
}

.link-card {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-bg-secondary);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  transition: all var(--transition-fast);
}

.link-card:hover {
  background: var(--color-bg-hover);
  border-color: var(--color-accent);
  transform: translateX(4px);
}

.link-icon-wrapper {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: var(--radius-md);
  transition: all var(--transition-fast);
}

.mod-🎮 { color: var(--color-warning); background: var(--color-warning-light); }
.mod-🌐 { color: var(--color-info); background: var(--color-info-light); }
.mod-📺 { color: var(--color-error); background: var(--color-error-light); }
.mod-stats { color: var(--color-success); background: var(--color-success-light); }

.link-icon-img {
  width: 24px;
  height: 24px;
  object-fit: contain;
  border-radius: var(--radius-sm);
}

.link-label {
  flex: 1;
  font-weight: var(--font-weight-medium);
  color: var(--color-text-primary);
}

.link-arrow {
  color: var(--color-accent);
  font-size: var(--font-size-lg);
  transition: transform var(--transition-fast);
}

.link-card:hover .link-arrow {
  transform: translateX(4px);
}

/* Tour Logs Highlight Card */
.tour-stats-section {
  margin-top: var(--space-6);
  padding-top: var(--space-6);
  border-top: 1px solid var(--color-border);
}

.tour-stats-section h3 {
  margin-bottom: var(--space-4);
}

.tour-logs-highlight {
  background: rgba(59, 177, 67, 0.1);
  border: 1px solid rgba(59, 177, 67, 0.3);
  padding: var(--space-4);
}

.tour-logs-highlight:hover {
  background: rgba(59, 177, 67, 0.2);
  border-color: var(--color-brand-primary);
}

.tour-logs-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.link-sublabel {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  font-weight: var(--font-weight-normal);
}

/* Guide Link Section */
.tour-guide {
  margin-top: var(--space-6);
  padding-top: var(--space-6);
  border-top: 1px solid var(--color-border);
}

.tour-guide h3 {
  margin-bottom: var(--space-4);
}

.guide-link {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-4);
  background: var(--color-info-light);
  border: 1px solid rgba(59, 130, 246, 0.3);
  border-radius: var(--radius-lg);
  transition: all var(--transition-fast);
}

.guide-link:hover {
  background: rgba(59, 130, 246, 0.2);
  border-color: var(--color-accent);
  transform: translateX(4px);
}

.guide-icon-wrapper {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  color: var(--color-info);
  background: rgba(59, 130, 246, 0.15);
  box-shadow: 0 0 15px rgba(59, 130, 246, 0.2);
}

.guide-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.guide-title {
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
}

.guide-subtitle {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.guide-arrow {
  color: var(--color-accent);
  font-size: var(--font-size-xl);
  transition: transform var(--transition-fast);
}

.guide-link:hover .guide-arrow {
  transform: translateX(4px);
}

.tour-predictions-highlight {
  background: var(--color-warning-light);
  border: 1px solid rgba(245, 158, 11, 0.3);
  padding: var(--space-4);
}
.tour-predictions-highlight:hover {
  background: rgba(245, 158, 11, 0.2);
  border-color: var(--color-warning);
}
.mod-predictions { color: var(--color-warning); background: var(--color-warning-light); }

.mod-build { color: #d6b84a; background: rgba(214, 184, 74, 0.1); }

.wip-card {
  cursor: default;
}

.wip-card:hover {
  transform: none;
  border-color: var(--color-border);
  background: var(--color-bg-secondary);
}

.wip-badge {
  display: inline-block;
  margin-left: var(--space-2);
  padding: 2px var(--space-2);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  text-transform: uppercase;
  letter-spacing: var(--letter-spacing-wide);
  color: #d6b84a;
  background: rgba(214, 184, 74, 0.12);
  border: 1px solid rgba(214, 184, 74, 0.3);
  border-radius: var(--radius-full);
  vertical-align: middle;
}

/* Responsive */
@media (max-width: 640px) {

  .settings-grid {
    flex-direction: column;
  }

  .links-grid {
    grid-template-columns: 1fr;
  }

  .discord-grid {
    grid-template-columns: 1fr;
  }

  .discord-icon {
    width: 40px;
    height: 40px;
  }
}

.tour-tabs {
  margin-bottom: var(--space-4);
}
</style>
