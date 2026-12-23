<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { ChevronDown, CircleUserRound } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import AccountLinks from './AccountLinks.vue'
import NavMenu from './NavMenu.vue'

const auth = useAuthStore()
</script>

<template>
  <div class="account">
    <NavMenu v-if="auth.user">
      <template #summary>
        <span class="account-name">{{ auth.user.user_metadata?.display_name || auth.user.email?.split('@')[0] }}</span>
        <span class="sr-only">, your account</span>
        <CircleUserRound :size="20" aria-hidden="true" />
        <ChevronDown :size="14" class="nav-chevron" aria-hidden="true" />
      </template>
      <AccountLinks />
    </NavMenu>
    <!-- The session arrives after the first paint. Until then the text keeps its room but says nothing. -->
    <RouterLink v-else to="/login" class="nav-item" :aria-label="auth.loading ? 'Account' : undefined">
      <span class="account-name" :class="{ unknown: auth.loading }">Log in</span>
      <CircleUserRound :size="20" aria-hidden="true" />
    </RouterLink>
  </div>
</template>

<style scoped>
.account {
  flex-shrink: 0;
  margin-left: auto;
}

.account-name {
  max-width: 9rem;
  overflow: hidden;
  text-overflow: ellipsis;
}

.account-name.unknown {
  visibility: hidden;
}

/* Only the picture. The text stays for screen readers. */
@media (max-width: 55em) {
  .account-name {
    position: absolute;
    width: 1px;
    height: 1px;
    clip-path: inset(50%);
  }
}
</style>
