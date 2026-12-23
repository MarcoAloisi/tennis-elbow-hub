<script setup lang="ts">
import { TriangleAlert, X } from 'lucide-vue-next'
defineProps({
  message: {
    type: String,
    required: true
  },
  dismissible: {
    type: Boolean,
    default: true
  }
})

defineEmits(['dismiss'])
</script>

<template>
  <div class="alert alert-error" role="alert">
    <TriangleAlert :size="16" aria-hidden="true" />
    <span class="alert-message">{{ message }}</span>
    <button 
      v-if="dismissible" 
      class="alert-dismiss" 
      @click="$emit('dismiss')"
      aria-label="Dismiss"
    >
      <X :size="16" aria-hidden="true" />
    </button>
  </div>
</template>

<style scoped>
.alert {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}

.alert-message {
  flex: 1;
}

.alert-dismiss {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
  opacity: 0.7;
  transition: opacity var(--transition-fast);
}

.alert-dismiss:hover {
  opacity: 1;
}
</style>
