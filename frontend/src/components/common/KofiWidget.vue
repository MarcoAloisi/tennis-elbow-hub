<script setup lang="ts">
defineProps({
  username: {
    type: String,
    default: 'tenniselbowhub' // Default username, user should update this
  }
})
</script>

<template>
  <a 
    class="kofi-widget"
    :href="`https://ko-fi.com/${username}`" 
    target="_blank"
    rel="noopener noreferrer"
  >
    <div class="kofi-icon">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="heart-svg">
        <path d="M2.004 9.601l.496-5.65C2.66 2.376 3.996 1.157 5.568 1.157h9.049c1.572 0 2.908 1.22 3.068 2.793l.496 5.65a5.57 5.57 0 0 1-2.905 5.253 2.016 2.016 0 0 0 1.942 1.487h-10.43c.957 0 1.764-.675 1.942-1.487a5.57 5.57 0 0 1-2.905-5.253zM15.918 13.91l-.22-2.502c-.08-.916.643-1.688 1.56-1.688.85 0 1.558.653 1.636 1.498l.205 2.196c.094 1.002-.577 1.92-1.539 2.1l-.813.153a1.644 1.644 0 0 1-1.928-1.564l1.1.192.812-.153c.12-.023.204-.138.192-.264l-.204-2.196a.14.14 0 0 0-.135-.125c-.076 0-.137.064-.13.14l.22 2.502a.14.14 0 0 1-.165.132l-1.1-.192A.144.144 0 0 0 15 13.145z"/>
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
      </svg>
    </div>
    <span class="kofi-text">Buy me a coffee</span>
  </a>
</template>

<style scoped>
/* In the page, above the footer: it covers nothing, with or without a bottom bar */
.kofi-widget {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  width: fit-content;
  min-height: 44px;
  margin: var(--space-8) auto 0;
  padding: 0 var(--space-4);
  background-color: var(--color-surface);
  box-shadow: 0 0 0 1px var(--color-border);
  color: var(--color-text-primary);
  border-radius: var(--radius-full);
  font-weight: var(--font-weight-semibold);
  font-size: var(--font-size-sm);
  transition: filter var(--transition-fast), transform 100ms;
}

.kofi-widget:hover {
  color: var(--color-text-primary);
  filter: brightness(1.15);
}

.kofi-widget:active {
  transform: translateY(1px);
}

.kofi-icon {
  display: flex;
  color: var(--color-text-secondary);
}

.heart-svg {
  width: 20px;
  height: 20px;
}

/* The page is 1200px wide. From here the margin beside it has room for a 76px tile that stays in view.
   From 1600px the tour promos use that margin down to 700px, so the tile needs height below them. */
@media (min-width: 1400px) and (max-width: 1599px), (min-width: 1600px) and (min-height: 832px) {
  .kofi-widget {
    position: fixed;
    right: var(--space-4);
    bottom: var(--space-6);
    z-index: 100;
    flex-direction: column;
    gap: var(--space-1);
    width: 76px;
    margin: 0;
    padding: var(--space-3) var(--space-2);
    border-radius: var(--radius-lg);
    font-size: var(--font-size-xs);
    text-align: center;
  }
}
</style>
