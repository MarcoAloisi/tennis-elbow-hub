<script setup lang="ts">
import { useId } from 'vue'
import { RouterLink } from 'vue-router'

/** A block of the home page: title, where the rest is, and a sample of it. */
defineProps<{ title: string; to?: string; link?: string }>()
const id = useId()
</script>

<template>
  <section class="home-section" :aria-labelledby="id">
    <header>
      <h2 :id="id">{{ title }}</h2>
      <slot name="note" />
      <RouterLink v-if="to" :to="to" class="more">{{ link }}</RouterLink>
    </header>
    <slot />
  </section>
</template>

<style scoped>
.home-section {
  min-width: 0;
}

header {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--gap-control) var(--gap-group);
  margin-bottom: var(--gap-group);
}

header :deep(.note) {
  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;
}

.more {
  margin-left: auto;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

/* The title keeps its own line, or the rows below jump when the font arrives. */
@media (max-width: 768px) {
  header:has(:deep(.note)) h2 {
    flex-basis: 100%;
  }
}
</style>
