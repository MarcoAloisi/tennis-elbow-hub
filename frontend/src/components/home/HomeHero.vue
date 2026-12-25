<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <section class="hero">
    <h1>Tennis&nbsp;Elbow&nbsp;4 online&nbsp;matches, live.</h1>
    <p>
      Follow XKT, WTSL and Vanilla matches as they are played, and get statistics from your
      own match logs.
    </p>
    <div class="actions">
      <RouterLink to="/live" class="btn btn-primary btn-lg">Open live scores</RouterLink>
      <RouterLink to="/analysis" class="btn btn-secondary btn-lg">Analyze a match log</RouterLink>
    </div>
  </section>
</template>

<style scoped>
.hero h1 {
  margin: 0;
  font-size: var(--font-size-display);
  line-height: 1;
}

.hero p {
  max-width: 44ch;
  margin-top: var(--gap-group);
  font-size: var(--font-size-lg);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--gap-control);
  margin-top: var(--gap-block);
}

@media (max-width: 768px) {
  .actions .btn {
    flex: 1 1 100%;
  }
}
</style>
