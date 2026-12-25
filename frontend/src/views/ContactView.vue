<script setup lang="ts">
import { CircleCheck } from 'lucide-vue-next'
import { ref, computed } from 'vue'
import { apiUrl } from '../config/api'

const form = ref({
  name: '',
  discord: '',
  message: ''
})

const status = ref('idle') // idle | sending | success | error
const errorMsg = ref('')

const isValid = computed(() => {
  return (
    form.value.name.trim().length >= 1 &&
    form.value.discord.trim().length >= 2 &&
    form.value.message.trim().length >= 10
  )
})

const charsRemaining = computed(() => 2000 - form.value.message.length)

const submit = async () => {
  if (!isValid.value || status.value === 'sending') return

  status.value = 'sending'
  errorMsg.value = ''

  try {
    const response = await fetch(apiUrl('/api/contact/send'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.value.name.trim(),
        discord: form.value.discord.trim(),
        message: form.value.message.trim()
      })
    })

    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      throw new Error(data.detail || 'Failed to send message')
    }

    status.value = 'success'
    form.value = { name: '', discord: '', message: '' }
  } catch (err) {
    status.value = 'error'
    errorMsg.value =
      err.message ||
      'Something went wrong. Please try again or reach out on Discord.'
  }
}

const resetForm = () => {
  status.value = 'idle'
  errorMsg.value = ''
}
</script>

<template>
  <div class="contact-view">
    <div class="contact-content">
      <h1>Contact</h1>
      <p class="page-lead contact-subtitle">
        We answer on Discord, usually within two days. If it is urgent, ask in the
        <a href="https://discord.com/invite/PY7hZXZcF6" target="_blank" rel="noopener noreferrer">Tennis Elbow 4 Tour Discord</a>.
      </p>

      <!-- Success State -->
      <div v-if="status === 'success'" class="success-card">
        <CircleCheck class="success-icon" :size="40" aria-hidden="true" />
        <h2>Message sent</h2>
        <p>We will answer you on Discord.</p>
        <button class="btn btn-primary" @click="resetForm">Send another message</button>
      </div>

      <!-- Form -->
      <form v-else class="contact-form" @submit.prevent="submit">
        <div class="form-group">
          <label for="contact-name">Name</label>
          <input
            id="contact-name"
            v-model="form.name"
            type="text"
            maxlength="100"
            required
          />
        </div>

        <div class="form-group">
          <label for="contact-discord">Discord username</label>
          <input
            id="contact-discord"
            v-model="form.discord"
            type="text"
            maxlength="100"
            required
          />
        </div>

        <div class="form-group">
          <label for="contact-message">Message</label>
          <textarea
            id="contact-message"
            v-model="form.message"
            placeholder="At least 10 characters"
            maxlength="2000"
            rows="6"
            required
          ></textarea>
          <span v-if="charsRemaining < 100" class="chars-left">{{ charsRemaining }} characters left</span>
        </div>

        <div v-if="status === 'error'" class="alert-error" role="alert">
          {{ errorMsg }}
        </div>

        <button
          type="submit"
          class="btn btn-primary btn-lg"
          :class="{ loading: status === 'sending' }"
          :disabled="!isValid || status === 'sending'"
        >
          <span v-if="status === 'sending'" class="spinner"></span>
          {{ status === 'sending' ? 'Sending…' : 'Send message' }}
        </button>
      </form>
    </div>
  </div>
</template>

<style scoped>
.contact-view {
  min-height: 100%;
  max-width: 640px;
  margin: 0 auto;
  padding-bottom: var(--space-12);
}

.contact-content {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-8) var(--space-12);
}

.contact-subtitle {
  margin: var(--space-3) 0 var(--space-6);
}

.contact-subtitle a {
  color: var(--color-accent);
  text-decoration: none;
  font-weight: var(--font-weight-medium);
}

.contact-subtitle a:hover {
  text-decoration: underline;
}

/* Form */
.contact-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.form-group label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
}

.form-group input,
.form-group textarea {
  background: var(--color-bg-secondary);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding: var(--space-3) var(--space-4);
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
  font-family: inherit;
}

.form-group input::placeholder,
.form-group textarea::placeholder {
  color: var(--color-text-muted);
}

.form-group textarea {
  resize: vertical;
  min-height: 120px;
}

.chars-left {
  font-size: var(--font-size-sm);
  color: var(--color-error);
}

.spinner {
  width: 16px;
  height: 16px;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-top-color: var(--color-text-inverse);
  border-radius: 50%;
  animation: spin 0.6s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* Success */
.success-card {
  text-align: center;
  padding: var(--space-8) 0;
}

.success-icon {
  margin: 0 auto var(--space-4);
  color: var(--color-success);
}

.success-card h2 {
  margin-bottom: var(--space-3);
}

.success-card p {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  margin-bottom: var(--space-6);
}

@media (max-width: 768px) {
  .contact-content {
    padding: var(--space-6);
  }
}
</style>
