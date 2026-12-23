<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { ChevronDown } from 'lucide-vue-next'
import AccountLinks from './AccountLinks.vue'
import AccountMenu from './AccountMenu.vue'
import LiveLabel from './LiveLabel.vue'
import NavMenu from './NavMenu.vue'
import { DESTINATIONS, useCurrent, type Destination } from './destinations'
import { useLiveCount } from './useLiveCount'
import { useResultsLink } from './useResultsLink'
import './nav.css'

const count = useLiveCount({ ask: true })
const { current, section } = useCurrent()
useResultsLink()

// One bar at every width. What does not fit moves into More, in this order, by CSS alone.
const all = Object.keys(DESTINATIONS) as Destination[]
const inMore = all.filter((key) => key !== 'live')
</script>

<template>
  <header class="nav-bar">
    <div class="nav-row">
      <RouterLink to="/" class="nav-brand">
        <i class="nav-logo" aria-hidden="true"></i>
        <span class="brand-text">Tennis Elbow Hub</span>
      </RouterLink>

      <nav class="main-nav" aria-label="Main navigation">
        <ul class="nav-list">
          <li v-for="key in all" :key="key" :class="`bar-${key}`">
            <RouterLink :to="DESTINATIONS[key].to" class="nav-item" :aria-current="current(key)">
              <LiveLabel v-if="key === 'live'" :count="count" />
              <template v-else>{{ DESTINATIONS[key].label }}</template>
            </RouterLink>
          </li>
          <li class="more" :data-section="section()">
            <NavMenu>
              <template #summary>
                More<span class="sr-only here">, has the current page</span>
                <ChevronDown :size="14" class="nav-chevron" aria-hidden="true" />
              </template>
              <ul class="nav-panel-list">
                <li v-for="key in inMore" :key="key" :class="`more-${key}`">
                  <RouterLink :to="DESTINATIONS[key].to" :aria-current="current(key)">{{ DESTINATIONS[key].label }}</RouterLink>
                </li>
              </ul>
              <AccountLinks />
              <ul class="nav-panel-list">
                <li><a href="https://ko-fi.com/marcolinote4" target="_blank" rel="noopener noreferrer">Buy me a coffee</a></li>
              </ul>
            </NavMenu>
          </li>
        </ul>
      </nav>

      <AccountMenu class="bar-account" />
    </div>
  </header>
</template>

<style scoped>
.more,
.more-results,
.more-guides {
  display: none;
}

/* More is marked while it holds the current page. Which pages it holds depends on the width. */
.more {
  --here: none;
}

.here,
.more :deep(summary)::after {
  display: var(--here);
}

/* In em, so a visitor with larger text gets the layout of a narrower screen */
@media (max-width: 67.5em) {
  .brand-text {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}

@media (max-width: 45em) {
  .bar-outfits,
  .bar-analysis,
  .bar-tours,
  .bar-account {
    display: none;
  }

  .main-nav {
    flex: 1;
  }

  /* The width of each place does not depend on its text, so nothing moves when the web font replaces the system one */
  .main-nav .nav-list > li {
    flex: 1 1 4rem;
  }

  .main-nav .nav-list > .bar-live {
    flex-basis: 5rem;
  }

  .main-nav .nav-list > .bar-guides {
    flex-basis: 3.75rem;
  }

  .main-nav .nav-list > .more {
    flex-basis: 4.25rem;
  }

  .more :deep(summary) {
    gap: var(--space-1);
  }

  .more {
    display: block;
    margin-left: auto;
  }

  .main-nav .nav-list > li > .nav-item,
  .more :deep(summary) {
    justify-content: center;
  }

  .main-nav .nav-list > li > .nav-item,
  .more :deep(summary) {
    padding-inline: var(--space-1);
  }

  .more:is([data-section='outfits'], [data-section='analysis'], [data-section='tours']) {
    --here: inline;
  }

  .more :deep(summary)::after {
    content: '';
    position: absolute;
    inset: auto 0 0;
    border-top: 2px solid var(--color-brand-primary);
  }
}

@media (max-width: 22.4em) {
  .bar-guides {
    display: none;
  }

  .more-guides {
    display: block;
  }

  .more[data-section='guides'] {
    --here: inline;
  }
}

@media (max-width: 17em) {
  .bar-results {
    display: none;
  }

  .more-results {
    display: block;
  }

  .more[data-section='results'] {
    --here: inline;
  }
}
</style>
