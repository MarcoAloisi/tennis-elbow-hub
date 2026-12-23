<script setup lang="ts">
import { onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { acceptCookies, bannerOpen, initConsent, rejectCookies } from '@/utils/consent'

onMounted(initConsent)
</script>

<template>
  <Transition name="consent-slide">
    <div v-if="bannerOpen" id="cookie-consent" class="cookie-consent" role="dialog" aria-label="Cookie consent" tabindex="-1">
      <div class="consent-content">
        <div class="consent-text">
          <p>
            If you accept, we load Google Analytics to count visits and Google Ads and AdSense
            for advertising. They set cookies. See our
            <RouterLink to="/privacy-policy">Privacy Policy</RouterLink> for details.
          </p>
        </div>
        <div class="consent-actions">
          <button class="btn btn-secondary" @click="rejectCookies">
            Essential only
          </button>
          <button class="btn btn-primary" @click="acceptCookies">
            Accept all
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.cookie-consent {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 9999;
  background: var(--color-bg-secondary);
  padding: var(--space-3) var(--space-6);
}

.consent-content {
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-6);
}

.consent-text {
  flex: 1;
}

.consent-text p {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  line-height: var(--line-height-normal);
  margin: 0;
}

.consent-text a {
  color: var(--color-text-primary);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.consent-actions {
  display: flex;
  gap: var(--space-2);
  flex-shrink: 0;
}

.consent-slide-enter-active,
.consent-slide-leave-active {
  transition: transform 0.3s cubic-bezier(0.23, 1, 0.32, 1), opacity 0.2s;
}
.consent-slide-enter-from,
.consent-slide-leave-to {
  transform: translateY(100%);
  opacity: 0;
}

@media (max-width: 768px) {
  .cookie-consent {
    padding: var(--space-3) var(--space-4);
  }

  .consent-content {
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-3);
  }

  .consent-actions {
    width: 100%;
  }
}

/* Refusing must stand out as much as accepting: the banner already uses the default button tone. */
.btn-secondary {
  background: var(--color-bg-tertiary);
  border-color: var(--color-border-hover);
}
</style>
