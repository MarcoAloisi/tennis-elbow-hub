<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowRight } from 'lucide-vue-next'
import CourtAssembly from '@/components/court/CourtAssembly.vue'
import { useScoresStore } from '@/stores/scores'

const store = useScoresStore()

// Fetched on the client only, so the prerendered page ships without a stale board.
onMounted(() => {
  store.fetchScores()
})

const liveMatches = computed(() => store.servers.filter((s) => s.is_started))
</script>

<template>
  <div class="about-view">
    <!-- The court builds itself up beside this text as the page scrolls -->
    <div class="court-track">
      <!-- Hero Section -->
      <section class="hero">
        <div class="hero-copy">
          <h1>Tennis Elbow 4 online matches, live.</h1>
          <p class="hero-subtitle">
            Follow XKT, WTSL and Vanilla matches as they are played, and get statistics from your
            own match logs.
          </p>
          <div class="hero-actions">
            <RouterLink to="/live" class="btn btn-primary btn-lg">Open live scores</RouterLink>
            <RouterLink to="/analysis" class="btn btn-secondary btn-lg">Analyze a match log</RouterLink>
          </div>
        </div>
      </section>

      <CourtAssembly />

      <!-- Destinations -->
      <section class="destinations" aria-labelledby="destinations-heading">
        <h2 id="destinations-heading">What you can do here</h2>
        <ul>
          <li>
            <RouterLink to="/live" class="destination">
              <span class="destination-title">Live scores</span>
              <span class="destination-text">Every online match while it is played, with both ELO ratings and the win probability.</span>
              <span class="destination-meta">
                <template v-if="liveMatches.length"><i class="dot"></i>{{ liveMatches.length }} playing now</template>
                <ArrowRight :size="20" aria-hidden="true" />
              </span>
            </RouterLink>
          </li>
          <li>
            <RouterLink to="/analysis" class="destination">
              <span class="destination-title">Match analysis</span>
              <span class="destination-text">Upload the match logs the game saves and see your serve, return and point statistics.</span>
              <span class="destination-meta"><ArrowRight :size="20" aria-hidden="true" /></span>
            </RouterLink>
          </li>
          <li>
            <RouterLink to="/online-tours" class="destination">
              <span class="destination-title">Online tours</span>
              <span class="destination-text">How to join XKT and WTSL, with their rules, schedules and results.</span>
              <span class="destination-meta"><ArrowRight :size="20" aria-hidden="true" /></span>
            </RouterLink>
          </li>
          <li>
            <RouterLink to="/guides" class="destination">
              <span class="destination-title">Guides</span>
              <span class="destination-text">Videos and articles about playing Tennis Elbow 4 online.</span>
              <span class="destination-meta"><ArrowRight :size="20" aria-hidden="true" /></span>
            </RouterLink>
          </li>
        </ul>
      </section>
    </div>

    <!-- What is TE4 Section -->
    <section class="about-te4">
      <h2>What is Tennis Elbow 4?</h2>
      <p>
        Tennis Elbow 4 is a tennis simulation made by ManaGames. It has a career mode, online singles
        and doubles with an ELO rating that pairs players of similar level, and mods that add real
        players, tournaments and surfaces.
      </p>
    </section>

    <!-- FAQ Section -->
    <section class="faq">
      <h2>Frequently asked questions</h2>
      <div class="faq-list">
        <details class="faq-item" open>
          <summary>How do the live scores work?</summary>
          <p>
            The site reads the online match list of Tennis Elbow 4 every few seconds. When a
            player opens a match, it appears on the board with the score, both ELO ratings, the
            surface and how long it has been going.
          </p>
        </details>

        <details class="faq-item">
          <summary>How do I upload a match log for analysis?</summary>
          <p>
            After you play online, the game saves an HTML match log in your profile folder. Open
            <RouterLink to="/analysis">Match analysis</RouterLink>, choose the file and select
            the names you play with. You get the statistics of every match in it.
          </p>
        </details>

        <details class="faq-item">
          <summary>What are the XKT and WTSL tours?</summary>
          <p>
            They are competitive tours run by the community, with scheduled tournaments and
            season rankings. <RouterLink to="/online-tours">Online tours</RouterLink> explains
            the rules, the schedule and how to join each one.
          </p>
        </details>

        <details class="faq-item">
          <summary>Is Tennis Elbow Hub free to use?</summary>
          <p>
            Yes. Live scores, match analysis, tours and guides are free for everyone. You can
            support the site with the Ko-fi button.
          </p>
        </details>

        <details class="faq-item">
          <summary>Does Tennis Elbow Hub store my data?</summary>
          <p>
            You can use live scores, match analysis and guides without an account. An account
            stores your display name and email address, and you need one to upload outfits.
            Uploaded match logs are read by our server to produce your statistics and are not
            saved. If you accept cookies, we use Google Analytics for usage statistics and
            Google AdSense for advertising. See the <RouterLink to="/privacy-policy">privacy
            policy</RouterLink>.
          </p>
        </details>
      </div>
    </section>
  </div>
</template>

<style scoped>
.about-view {
  min-height: 100%;
}

/* Hero */
.hero {
  padding: var(--space-12) 0 var(--space-6);
}

.hero h1 {
  font-size: var(--font-size-display);
  font-weight: var(--font-weight-bold);
  line-height: 1;
  letter-spacing: var(--letter-spacing-tight);
  text-wrap: balance;
}

.hero-subtitle {
  font-size: var(--font-size-lg);
  color: var(--color-text-secondary);
  max-width: 44ch;
  margin-top: var(--space-4);
  line-height: var(--line-height-normal);
}

.hero-actions {
  display: flex;
  gap: var(--space-3);
  flex-wrap: wrap;
  align-items: center;
  margin-top: var(--space-8);
}

/* Destinations */
.destinations {
  margin-top: var(--space-16);
}

.destinations ul {
  margin-top: var(--space-4);
  display: grid;
  gap: 2px;
}

.destination {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr) auto;
  gap: var(--space-6);
  align-items: start;
  padding: var(--space-4) var(--space-4);
  border-radius: var(--radius-lg);
  color: inherit;
  transition: background-color var(--transition-fast);
}

.destination:hover {
  background: var(--color-bg-card);
  color: inherit;
}

.destination-title {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
  letter-spacing: var(--letter-spacing-tight);
  color: var(--color-text-primary);
}

.destination-text {
  max-width: 62ch;
  color: var(--color-text-secondary);
}

.destination-meta {
  font-variant-numeric: tabular-nums;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding-top: var(--space-1);
  white-space: nowrap;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.destination:hover .destination-meta {
  color: var(--color-brand-primary);
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-brand-live);
}

/* TE4 Section */
.about-te4 {
  margin-top: var(--space-16);
}

.about-te4 p {
  margin-top: var(--space-4);
  max-width: 68ch;
  color: var(--color-text-secondary);
  line-height: var(--line-height-relaxed);
}

/* FAQ */
.faq {
  margin-top: var(--space-16);
}

.faq-list {
  display: grid;
  gap: 2px;
  margin-top: var(--space-4);
  max-width: 820px;
}

.faq-item {
  background: var(--color-bg-card);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.faq-item summary {
  padding: var(--space-4) var(--space-4);
  min-height: 56px;
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
  cursor: pointer;
  list-style: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  transition: background-color var(--transition-fast);
}

.faq-item summary:hover {
  background: var(--color-bg-secondary);
}

.faq-item summary::after {
  content: '+';
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-normal);
  color: var(--color-text-muted);
}

.faq-item[open] summary::after {
  content: '\2212';
}

.faq-item summary::-webkit-details-marker {
  display: none;
}

.faq-item p {
  padding: 0 var(--space-4) var(--space-4);
  max-width: 70ch;
  font-size: var(--font-size-base);
  color: var(--color-text-secondary);
  line-height: var(--line-height-relaxed);
}

.faq-item a {
  color: var(--color-text-primary);
  text-decoration: underline;
  text-underline-offset: 2px;
}

/* Responsive */
/* The tall rows are the distance the court needs to build itself */
@media (min-width: 1025px) {
  .court-track {
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
    column-gap: var(--space-8);
    margin-top: calc(var(--space-6) * -1);
  }

  .hero {
    grid-area: 1 / 1;
    display: grid;
    align-content: center;
    min-height: calc(92svh - 60px);
  }

  .court-assembly {
    grid-area: 1 / 2 / span 2;
  }

  .destinations {
    grid-area: 2 / 1;
    margin-top: 0;
    padding-bottom: 20svh;
  }

  .destinations li {
    min-height: 24svh;
  }

  .destination {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--space-2) var(--space-4);
  }

  .destination-text {
    grid-column: 1 / -1;
    grid-row: 2;
  }
}

@media (max-width: 1024px) {
  .hero {
    padding-top: var(--space-6);
  }

  .destinations {
    margin-top: var(--space-6);
  }

  .destinations li {
    min-height: 20svh;
  }
}

@media (max-width: 768px) {
  .destination {
    grid-template-columns: 1fr auto;
    gap: var(--space-2) var(--space-4);
    padding: var(--space-4) 0;
  }

  .destination-text {
    grid-column: 1 / -1;
    grid-row: 2;
  }

  .hero-actions .btn {
    flex: 1 1 100%;
  }
}
</style>
