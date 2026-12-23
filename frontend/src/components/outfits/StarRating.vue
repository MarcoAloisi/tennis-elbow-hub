<script setup lang="ts">
import { ref } from 'vue'
import { Star } from 'lucide-vue-next'

const props = defineProps<{
  avgRating: number | null
  ratingCount: number
  userRating: number | null
  interactive: boolean
}>()

const emit = defineEmits<{ rate: [value: number] }>()

const hovered = ref<number | null>(null)

function activeStars() {
  return hovered.value ?? props.userRating ?? Math.round(props.avgRating ?? 0)
}

function starClass(star: number) {
  return activeStars() >= star ? 'filled' : 'empty'
}
</script>

<template>
  <div class="star-rating">
    <div class="stars" :class="{ interactive }">
      <button
        v-for="star in 5"
        :key="star"
        class="star-btn"
        :class="starClass(star)"
        :disabled="!interactive"
        :aria-label="`Rate ${star} star${star > 1 ? 's' : ''}`"
        @mouseenter="interactive && (hovered = star)"
        @mouseleave="interactive && (hovered = null)"
        @click="interactive && emit('rate', star)"
      ><Star :size="16" fill="currentColor" aria-hidden="true" /></button>
    </div>
    <span v-if="ratingCount > 0" class="rating-meta">
      {{ avgRating?.toFixed(1) }} · {{ ratingCount }} {{ ratingCount === 1 ? 'rating' : 'ratings' }}
    </span>
    <span v-else class="rating-meta no-ratings">No ratings yet</span>
  </div>
</template>

<style scoped>
.star-rating {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-2);
}

.stars {
  display: flex;
}

.star-btn {
  background: none;
  border: none;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  color: var(--color-text-muted);
  cursor: default;
  transition: color 0.1s;
}

.star-btn.filled {
  color: var(--color-rating);
}

.stars.interactive .star-btn {
  cursor: pointer;
}

.stars.interactive .star-btn:hover,
.stars.interactive .star-btn.filled {
  color: var(--color-rating);
}

.rating-meta {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
}

.no-ratings {
  color: var(--color-text-muted);
}
</style>
