<template>
  <div class="auth-page">
    <div class="auth-card">
      <h1>Sign up</h1>

      <form @submit.prevent="handleSignup">
        <div class="field">
          <label for="signup-name">Display name</label>
          <input id="signup-name" v-model="displayName" type="text" required />
        </div>
        <div class="field">
          <label for="signup-email">Email</label>
          <input id="signup-email" v-model="email" type="email" required />
        </div>
        <div class="field">
          <label for="signup-password">Password</label>
          <input id="signup-password" v-model="password" type="password" required placeholder="At least 6 characters" minlength="6" />
        </div>

        <p v-if="authStore.error" class="alert-error" role="alert">{{ authStore.error }}</p>
        <p v-if="success" class="alert-success" role="status">Account created. Open the link in our email to confirm it.</p>

        <button type="submit" class="btn btn-primary" :disabled="authStore.loading">
          {{ authStore.loading ? 'Creating account…' : 'Sign up' }}
        </button>
      </form>

      <div class="auth-links">
        <router-link to="/login" class="auth-link">Already have an account? Log in</router-link>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import '@/assets/styles/auth.css'
import { ref } from 'vue'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
const displayName = ref('')
const email = ref('')
const password = ref('')
const success = ref(false)

async function handleSignup() {
  success.value = false
  try {
    await authStore.register(email.value, password.value, displayName.value)
    success.value = true
  } catch {
    // error shown via authStore.error
  }
}
</script>
