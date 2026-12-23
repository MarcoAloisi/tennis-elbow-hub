<template>
  <div class="auth-page">
    <div class="auth-card">
      <h1>Set New Password</h1>

      <form @submit.prevent="handleReset">
        <div class="field">
          <label for="reset-password">New Password</label>
          <input id="reset-password" autocomplete="new-password" v-model="password" type="password" required placeholder="Min 6 characters" minlength="6" />
        </div>
        <div class="field">
          <label for="reset-confirm">Confirm Password</label>
          <input id="reset-confirm" autocomplete="new-password" v-model="confirm" type="password" required placeholder="Repeat password" />
        </div>

        <p v-if="mismatch" class="alert-error" role="alert">Passwords do not match</p>
        <p v-if="authStore.error" class="alert-error" role="alert">{{ authStore.error }}</p>
        <p v-if="success" class="alert-success" role="status">Password updated! Redirecting to login...</p>

        <button type="submit" class="btn btn-primary" :disabled="authStore.loading">
          {{ authStore.loading ? 'Updating...' : 'Update Password' }}
        </button>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import '@/assets/styles/auth.css'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
const router = useRouter()
const password = ref('')
const confirm = ref('')
const mismatch = ref(false)
const success = ref(false)

async function handleReset() {
  mismatch.value = false
  if (password.value !== confirm.value) {
    mismatch.value = true
    return
  }
  try {
    await authStore.updatePassword(password.value)
    success.value = true
    setTimeout(() => router.push('/login'), 2000)
  } catch {
    // error shown via authStore.error
  }
}
</script>
