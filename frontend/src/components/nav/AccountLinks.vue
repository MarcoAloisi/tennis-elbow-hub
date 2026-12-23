<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
</script>

<template>
  <ul v-if="auth.user" class="nav-panel-list" aria-label="Your account">
    <li class="nav-panel-name">{{ auth.user.user_metadata?.display_name || auth.user.email?.split('@')[0] }}</li>
    <li><RouterLink to="/profile">My profile</RouterLink></li>
    <template v-if="auth.isAdmin">
      <li><RouterLink to="/admin/players">Players DB</RouterLink></li>
      <li><RouterLink to="/admin/panel">Admin panel</RouterLink></li>
      <li><RouterLink to="/admin/users">Registered users</RouterLink></li>
    </template>
    <li><button type="button" @click="auth.logout()">Log out</button></li>
  </ul>
  <ul v-else class="nav-panel-list" aria-label="Your account">
    <li><RouterLink to="/login">Log in</RouterLink></li>
  </ul>
</template>
