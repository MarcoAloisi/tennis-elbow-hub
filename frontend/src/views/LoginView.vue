<script setup lang="ts">
import '@/assets/styles/auth.css'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const authStore = useAuthStore()

const email = ref('')
const password = ref('')
const isSubmitting = ref(false)
const errorMessage = ref('')

async function handleForgotPassword() {
  const email = prompt('Enter your email address:')
  if (!email) return
  try {
    await authStore.resetPassword(email)
    alert('We sent you an email to reset your password.')
  } catch {
    alert('The email could not be sent. Try again.')
  }
}

const handleLogin = async () => {
  if (!email.value || !password.value) return
  
  isSubmitting.value = true
  errorMessage.value = ''
  
  try {
    await authStore.login(email.value, password.value)
    // Redirect to home or wherever they came from
    router.push('/')
  } catch (error) {
    errorMessage.value = error.message || 'Could not log in. Check your email and password.'
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <div class="auth-page">
    <div class="auth-card">
      <h1>Log in</h1>

      <form @submit.prevent="handleLogin">
        <div class="field">
          <label for="email">Email</label>
          <input 
            type="email" 
            id="email" 
            v-model="email" 
            required 
            :disabled="isSubmitting"
          />
        </div>

        <div class="field">
          <label for="password">Password</label>
          <input 
            type="password" 
            id="password" 
            v-model="password" 
            required 
            :disabled="isSubmitting"
          />
        </div>

        <div v-if="errorMessage" class="alert-error" role="alert">
          {{ errorMessage }}
        </div>

        <button type="submit" class="btn btn-primary" :disabled="isSubmitting">
          <span v-if="isSubmitting">Logging in…</span>
          <span v-else>Log in</span>
        </button>
      </form>

      <div class="auth-links">
        <router-link to="/signup" class="auth-link">Don't have an account? Sign up</router-link>
        <button type="button" class="auth-link" @click="handleForgotPassword">Forgot password?</button>
      </div>
    </div>
  </div>
</template>
