<script setup lang="ts">
defineProps<{ matchName: string }>()
</script>

<template>
  <button type="button" class="btn btn-tinted" :aria-label="`Game log: ${matchName}`">
    <!-- Points won by one player above and by the other below, as in the log itself. -->
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2.5 7V3M6.2 7V5M9.8 9v4M13.5 9v2" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
    Game log
  </button>
</template>
