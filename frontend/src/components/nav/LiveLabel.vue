<script setup lang="ts">
defineProps<{ count: number | null }>()
</script>

<template>
  <span class="live-label">
    <i class="live-dot" :class="{ on: count }"></i>
    <span class="live-text">
      <template v-if="count === null">Live<span class="sr-only"> scores</span></template>
      <template v-else><b>{{ count }}</b> live <span class="sr-only">{{ count === 1 ? 'match' : 'matches' }}, live scores</span></template>
    </span>
  </span>
</template>

<style scoped>
.live-label {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  font-variant-numeric: tabular-nums;
}

/* A ring when nothing is live or nothing is known, filled when something is */
.live-dot {
  flex: none;
  width: 8px;
  height: 8px;
  border: 2px solid var(--color-text-muted);
  border-radius: 50%;
}

.live-dot.on {
  border-width: 4px;
  border-color: var(--color-brand-live);
}

.live-text b {
  margin-right: 2px;
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
  line-height: 0; /* the large count must not make the cell taller when it arrives */
}

/* Room for the widest count, so its arrival moves nothing */
.live-text::after {
  content: '88 live8'; /* the last digit makes up for the larger count */
  display: block;
  height: 0;
  overflow: hidden;
  visibility: hidden;
  font-weight: var(--font-weight-bold);
}
</style>
