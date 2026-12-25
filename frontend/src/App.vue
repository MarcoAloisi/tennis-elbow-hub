<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RouterView, RouterLink, useRoute } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useAuthStore } from './stores/auth'
import { usePresenceStore } from './stores/presence'
import SiteHeader from './components/nav/SiteHeader.vue'
import TourPromo from './components/common/TourPromo.vue'
import KofiWidget from './components/common/KofiWidget.vue'
import CookieConsent from './components/common/CookieConsent.vue'
import InstagramCTA from './components/common/InstagramCTA.vue'
import { useModalAccessibility } from './composables/useModalAccessibility'
import { bannerOpen } from './utils/consent'

const route = useRoute()

// Per-route title/description, baked into the prerendered HTML for each
// route (replaces the old document.title mutation in a router guard, which
// only ever ran after client-side hydration and left every prerendered page
// with the same static <head> from index.html).
const SITE_URL = 'https://tenniselbowhub.live'

useHead({
  title: () => `${(route.meta.title as string) || 'Tennis Elbow Hub'} | Tennis Elbow Hub`,
  link: [
    { rel: 'canonical', href: () => `${SITE_URL}${route.path}` },
  ],
  meta: [
    {
      name: 'description',
      content: () => (route.meta.description as string) || 'Tennis Elbow Hub - Live scores and match analysis for Tennis Elbow 4',
    },
    {
      property: 'og:title',
      content: () => `${(route.meta.title as string) || 'Tennis Elbow Hub'} | Tennis Elbow Hub`,
    },
    {
      property: 'og:description',
      content: () => (route.meta.description as string) || 'Tennis Elbow Hub - Live scores and match analysis for Tennis Elbow 4',
    },
    { property: 'og:url', content: () => `${SITE_URL}${route.path}` },
    { property: 'og:image', content: `${SITE_URL}/logo.png` },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary' },
  ],
})

const authStore = useAuthStore()
const presenceStore = usePresenceStore()

onMounted(() => {
  authStore.initAuth()
})

const showBanners = computed(
  () => route.path === '/live' || route.path.startsWith('/online-tours'),
)

// A hidden <video> still downloads, so the promos are only rendered while the
// CSS below shows the rails. The rails themselves stay, to hold the layout.
const railsFit = ref(false)
onMounted(() => {
  const query = window.matchMedia('(min-width: 1600px)')
  railsFit.value = query.matches
  query.addEventListener('change', (e) => { railsFit.value = e.matches })
})

function openCookieSettings(event: MouseEvent) {
  const opener = event.currentTarget as HTMLElement
  bannerOpen.value = true
  nextTick(() => document.getElementById('cookie-consent')?.focus())
  watch(bannerOpen, () => opener.focus(), { once: true })
}

// Display name edit modal state
const showNameModal = ref(false)
const editName = ref('')
const nameError = ref('')

// Focus trap + Escape key for name modal
useModalAccessibility(showNameModal, {
  onClose: () => { showNameModal.value = false }
})

function openNameModal() {
  editName.value = authStore.user?.user_metadata?.display_name || authStore.user?.email?.split('@')[0] || ''
  nameError.value = ''
  showNameModal.value = true
}

async function submitNameChange() {
  if (!editName.value.trim()) return
  nameError.value = ''
  try {
    await authStore.updateDisplayName(editName.value.trim())
    showNameModal.value = false
  } catch (err) {
    nameError.value = err.message || 'Failed to update name.'
  }
}
</script>

<template>
  <div class="app-container">
    <!-- Skip to Content (Accessibility) -->
    <a href="#main-content" class="sr-only skip-link">Skip to main content</a>

    <SiteHeader />

    <!-- Content Wrapper with Ads -->
    <div class="content-wrapper">
      <aside v-if="showBanners" class="side-rail left">
        <TourPromo v-if="railsFit" tour="xkt" href="https://xkt-tour.com/" label="Visit xkt-tour.com" />
      </aside>

      <!-- Main Content -->
      <main id="main-content" class="app-main">
        <RouterView />
      </main>

      <aside v-if="showBanners" class="side-rail right">
        <TourPromo v-if="railsFit" tour="wtsl" href="https://www.wtslforum.com/" label="Visit wtslforum.com" />
      </aside>
    </div>
    
    <!-- Cookie Consent Banner -->
    <CookieConsent />

    <!-- Ko-fi Widget -->
    <KofiWidget username="marcolinote4" />

    <!-- Instagram CTA -->
    <InstagramCTA />

    <!-- Display Name Edit Modal -->
    <div v-if="showNameModal" class="modal-overlay" @click.self="showNameModal = false" role="dialog" aria-modal="true" aria-label="Edit display name">
      <div class="name-modal">
        <h3><label for="display-name-input">Set Display Name</label></h3>
        <input 
          id="display-name-input"
          v-model="editName" 
          type="text" 
          placeholder="Enter your display name" 
          maxlength="50"
          @keyup.enter="submitNameChange"
          class="name-input"
        />
        <p v-if="nameError" class="name-error">{{ nameError }}</p>
        <div class="name-modal-actions">
          <button class="btn btn-secondary" @click="showNameModal = false">Cancel</button>
          <button class="btn btn-primary" @click="submitNameChange" :disabled="!editName.trim()">Save</button>
        </div>
      </div>
    </div>

    <!-- Footer -->
    <footer class="app-footer">
      <div class="footer-inner">
        <div class="footer-meta">
          <p>Tennis Elbow Hub &copy; 2026. Live scores and match analysis for Tennis Elbow 4.</p>
          <p v-if="presenceStore.isConnected" class="footer-presence">{{ presenceStore.registeredCount }} members and {{ presenceStore.guestCount }} guests online</p>
        </div>
        <div class="footer-links">
          <RouterLink to="/about">About</RouterLink>
          <RouterLink to="/privacy-policy">Privacy Policy</RouterLink>
          <RouterLink to="/terms-of-service">Terms of Service</RouterLink>
          <RouterLink to="/contact">Contact</RouterLink>
          <button type="button" @click="openCookieSettings">Cookie settings</button>
        </div>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.app-container {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  min-height: 100dvh;
}

/* Layout Grid */
.content-wrapper {
  display: flex;
  justify-content: center;
  flex: 1; /* Take remaining height */
  width: 100%;
}

.app-main {
  width: 100%;
  max-width: 1248px;
  padding: var(--space-6) var(--space-6) var(--space-12);
  /* Removed margin: 0 auto as flex handles centering/layout */
}

/* Ad Rails */
.side-rail {
  display: none; /* Hidden by default */
  width: 200px; /* Base width for rail */
  padding-top: var(--space-6);
}

/* Responsive Ads: Show only on large screens */
@media (min-width: 1600px) {
  .side-rail {
    display: flex;
  }

  .side-rail.left {
    justify-content: flex-end;
    padding-right: var(--space-4);
  }

  .side-rail.right {
    justify-content: flex-start;
    padding-left: var(--space-4);
  }
}

.app-footer {
  margin-top: var(--space-6);
  background: var(--color-surface);
  padding: var(--space-6) var(--space-6) calc(var(--space-12) + var(--space-6) + var(--space-2)); /* clear of the floating button */
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  position: relative;
  z-index: var(--z-dropdown);
}

.footer-inner {
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-2) var(--space-6);
}

.app-footer p {
  color: inherit;
}

.footer-presence {
  margin-top: var(--space-1);
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.footer-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--space-6);
}

.footer-links a,
.footer-links button {
  color: var(--color-text-secondary);
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  transition: color var(--transition-fast);
}

.footer-links a:hover,
.footer-links button:hover {
  color: var(--color-text-primary);
}

/* Responsive */
@media (max-width: 768px) {
  .app-main {
    padding: var(--space-4);
  }

  .app-footer {
    padding-inline: var(--space-4);
  }
}

/* Skip Link */
.skip-link:focus {
  position: fixed;
  top: var(--space-2);
  left: var(--space-2);
  z-index: var(--z-modal);
  padding: var(--space-3) var(--space-4);
  background: var(--color-accent);
  color: var(--color-text-inverse);
  border-radius: var(--radius-md);
  font-weight: var(--font-weight-semibold);
  width: auto;
  height: auto;
  clip: auto;
  white-space: normal;
}

/* Display Name Modal */
.modal-overlay {
  position: fixed;
  top: 0; left: 0; right: 0; bottom: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: var(--z-modal);
  padding: var(--space-4);
}

.name-modal {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--pad-panel);
  width: 100%;
  max-width: 400px;
  box-shadow: var(--shadow-xl);
}

.name-modal h3 {
  margin: 0 0 var(--space-4) 0;
}

.name-input {
  width: 100%;
  padding: var(--space-3) var(--space-4);
  background: var(--color-bg-secondary);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  color: var(--color-text-primary);
  font-size: var(--font-size-base);
  font-family: inherit;
  margin-bottom: var(--space-3);
}

.name-input:focus {
  outline: none;
  border-color: var(--color-accent);
  box-shadow: 0 0 0 3px var(--color-accent-light);
}

.name-error {
  color: var(--color-error);
  font-size: var(--font-size-sm);
  margin: 0 0 var(--space-3) 0;
}

.name-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-3);
}
</style>
