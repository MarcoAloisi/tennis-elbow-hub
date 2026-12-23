<script setup lang="ts">
import { Check, Copy, Pencil, Trash2, User } from 'lucide-vue-next'
import { computed, ref } from 'vue'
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

// Format the date (e.g., "Feb 20, 2026")
const formattedDate = computed(() => {
  if (!props.outfit.created_at) return ''
  const date = new Date(props.outfit.created_at)
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  }).format(date)
})

</script>

<template>
  <div class="outfit-card">
    <div class="image-container">
      <img :src="outfit.image_url" :alt="outfit.title" class="outfit-image" loading="lazy" />
      <div class="category-badge">
        {{ outfit.category }}
      </div>
    </div>
    
    <div class="card-content">
      <h3 class="outfit-title">{{ outfit.title }}</h3>

      <StarRating
        :avg-rating="outfit.avg_rating ?? null"
        :rating-count="outfit.rating_count ?? 0"
        :user-rating="userRating"
        :interactive="!!authStore.user"
        @rate="handleRate"
      />
      <p v-if="rateError" class="rate-error">{{ rateError }}</p>

      <div class="meta-info">
        <span class="uploader">
          <User :size="16" aria-hidden="true" /> {{ outfit.uploader_name }}
        </span>
        <span class="date">{{ formattedDate }}</span>
      </div>
      
      <div v-if="authStore.isAdmin" class="admin-actions">
        <button class="btn btn-sm btn-secondary" @click="emit('edit', outfit)" title="Edit Outfit">
          <Pencil :size="16" aria-hidden="true" /> Edit
        </button>
        <button class="btn btn-sm btn-secondary" @click="deleteOutfit" :disabled="isDeleting" title="Delete Outfit">
          <template v-if="isDeleting">Deleting...</template>
          <template v-else><Trash2 :size="16" aria-hidden="true" /> Delete</template>
        </button>
      </div>
      
      <div class="code-section">
        <div class="code-preview" :title="outfit.outfit_code">
          {{ outfit.outfit_code }}
        </div>
        <button 
          class="btn btn-secondary"
          :class="{ 'copied': copied }"
          @click="copyCode"
          :title="copied ? 'Copied!' : 'Copy to clipboard'"
        >
          <span v-if="copied" class="icon-text"><Check :size="16" aria-hidden="true" /> Copied</span>
          <span v-else class="icon-text"><Copy :size="16" aria-hidden="true" /> Copy code</span>
        </button>
      </div>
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

.category-badge {
  position: absolute;
  top: 12px;
  right: 12px;
  background-color: var(--color-badge-bg);
  backdrop-filter: blur(4px);
  color: var(--color-text-primary);
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  text-transform: uppercase;
  letter-spacing: var(--letter-spacing-wide);
  border: 1px solid rgba(255, 255, 255, 0.2);
  box-shadow: 0 2px 4px rgba(0,0,0,0.3);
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
  margin: 0 0 var(--space-2) 0;
  line-height: var(--line-height-tight);
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.meta-info {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.uploader {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  min-width: 0;
  overflow-wrap: anywhere;
}

.meta-info .date {
  flex: none;
}

.code-section {
  margin-top: auto; /* Push to bottom */
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.code-preview {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  background: var(--color-bg-secondary);
  padding: var(--space-2);
  border-radius: var(--radius-sm);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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
