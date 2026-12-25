<script setup lang="ts">
import { Check, Copy, Pencil, Trash2 } from 'lucide-vue-next'
import { ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useOutfitsStore } from '@/stores/outfits'
import StarRating from '@/components/outfits/StarRating.vue'

const props = defineProps({
  outfit: {
    type: Object,
    required: true
  },
  userRating: {
    type: Number,
    default: null
  }
})

const emit = defineEmits(['edit'])

const authStore = useAuthStore()
const outfitsStore = useOutfitsStore()
const copied = ref(false)
const isDeleting = ref(false)

const copyCode = async () => {
  try {
    await navigator.clipboard.writeText(props.outfit.outfit_code)
    copied.value = true
    setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch (err) {
    console.error('Failed to copy text: ', err)
  }
}

const deleteOutfit = async () => {
  if (confirm('Are you sure you want to delete this outfit? This action cannot be undone.')) {
    isDeleting.value = true
    try {
      await outfitsStore.deleteOutfit(props.outfit.id, authStore.session?.access_token)
    } catch (err) {
      console.error('Failed to delete outfit:', err)
      alert('Failed to delete outfit. Please try again.')
      isDeleting.value = false
    }
  }
}

const rateError = ref<string | null>(null)

async function handleRate(val: number) {
  rateError.value = null
  try {
    await outfitsStore.rateOutfit(props.outfit.id, val, authStore.session?.access_token ?? '')
  } catch {
    rateError.value = 'Failed to submit rating. Please try again.'
  }
}

</script>

<template>
  <div class="outfit-card">
    <div class="image-container">
      <img :src="outfit.image_url" :alt="outfit.title" class="outfit-image" loading="lazy" />
    </div>
    
    <div class="card-content">
      <h3 class="outfit-title">{{ outfit.title }}</h3>
      <p class="uploader">by {{ outfit.uploader_name }}</p>

      <StarRating
        v-if="authStore.user || outfit.rating_count"
        :avg-rating="outfit.avg_rating ?? null"
        :rating-count="outfit.rating_count ?? 0"
        :user-rating="userRating"
        :interactive="!!authStore.user"
        @rate="handleRate"
      />
      <p v-if="rateError" class="rate-error">{{ rateError }}</p>

      <div v-if="authStore.isAdmin" class="admin-actions">
        <button class="btn btn-sm btn-secondary" @click="emit('edit', outfit)" title="Edit Outfit">
          <Pencil :size="16" aria-hidden="true" /> Edit
        </button>
        <button class="btn btn-sm btn-secondary" @click="deleteOutfit" :disabled="isDeleting" title="Delete Outfit">
          <template v-if="isDeleting">Deleting...</template>
          <template v-else><Trash2 :size="16" aria-hidden="true" /> Delete</template>
        </button>
      </div>
      
      <button class="btn btn-secondary copy-btn" :class="{ copied }" @click="copyCode">
        <template v-if="copied"><Check :size="16" aria-hidden="true" /> Copied</template>
        <template v-else><Copy :size="16" aria-hidden="true" /> Copy code</template>
      </button>
    </div>
  </div>
</template>

<style scoped>
.outfit-card {
  background: var(--color-bg-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  height: 100%;
}

.image-container {
  position: relative;
  width: 100%;
  padding-top: 100%; /* 1:1 Aspect Ratio (Square) by default */
  background-color: var(--color-bg-primary);
  overflow: hidden;
}

.outfit-image {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  object-fit: contain; /* Often better for outfits to avoid cropping */
}

.card-content {
  padding: var(--space-4);
  display: flex;
  flex-direction: column;
  flex-grow: 1;
}

.outfit-title {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
  color: var(--color-text-primary);
  margin: 0 0 var(--space-1) 0;
  line-height: var(--line-height-tight);
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.uploader {
  margin-bottom: var(--space-3);
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
}

.copy-btn {
  margin-top: auto; /* Push to bottom */
}

.copied {
  color: var(--color-success);
}

.admin-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
  margin-bottom: var(--space-3);
}

.rate-error {
  font-size: var(--font-size-xs);
  color: var(--color-error);
  margin: 0 0 var(--space-2) 0;
}
</style>
