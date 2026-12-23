<script setup lang="ts">
import { ref, computed, onMounted, onServerPrefetch } from 'vue'
import { useGuidesStore } from '@/stores/guides'
import { useAuthStore } from '@/stores/auth'
import GuideCard from '@/components/guides/GuideCard.vue'
import GuideFormModal from '@/components/guides/GuideFormModal.vue'
import { useDebouncedSearch } from '@/composables/useDebouncedSearch'
import { usePagination } from '@/composables/usePagination'
import { useModalAccessibility } from '@/composables/useModalAccessibility'
import { Plus, Search, Video, BookOpen, BookMarked } from 'lucide-vue-next'

const guidesStore = useGuidesStore()
const authStore = useAuthStore()

// State
const selectedTag = ref('All')
const selectedType = ref('')
const isFormOpen = ref(false)
const editingGuide = ref(null)
const deleteConfirm = ref(null)

// Computed filter tags: "All" + tags from API
const filterTags = computed(() => {
  return ['All', ...guidesStore.tags]
})

// Fetch helpers
function fetchCurrentPage() {
  guidesStore.fetchGuides({
    tag: selectedTag.value,
    type: selectedType.value,
    search: searchQuery.value,
    page: guidesStore.pagination.page,
    pageSize: 12
  })
}

function fetchFiltered(overrides = {}) {
  guidesStore.fetchGuides({
    tag: selectedTag.value,
    type: selectedType.value,
    search: searchQuery.value,
    page: 1,
    pageSize: 12,
    ...overrides
  })
}

// Runs only while prerendering: bakes the first page of guides into the HTML.
onServerPrefetch(() => Promise.all([guidesStore.fetchGuides(), guidesStore.fetchTags()]))

// In the browser this refreshes the prerendered list in the background.
onMounted(() => {
  guidesStore.fetchGuides()
  guidesStore.fetchTags()
})

// Live search with debounce (replaces manual setTimeout pattern)
const { searchQuery } = useDebouncedSearch((query) => {
  fetchFiltered({ search: query })
})

function setTag(tag) {
  selectedTag.value = tag
  fetchFiltered({ tag })
}

function setType(type) {
  selectedType.value = type
  fetchFiltered({ type })
}

// Pagination (replaces manual pageNumbers + goToPage)
const { pageNumbers, goToPage } = usePagination({
  currentPage: () => guidesStore.pagination.page,
  totalPages: () => guidesStore.pagination.totalPages,
  totalItems: () => guidesStore.pagination.total || 0,
  pageSize: 12,
  onPageChange: (page) => fetchFiltered({ page })
})

// Focus trap + Escape for delete modal
const deleteModalOpen = computed(() => !!deleteConfirm.value)
useModalAccessibility(deleteModalOpen, {
  onClose: () => { deleteConfirm.value = null }
})

// Admin actions
function openAddForm() {
  editingGuide.value = null
  isFormOpen.value = true
}

function handleEdit(guide) {
  editingGuide.value = guide
  isFormOpen.value = true
}

async function handleDelete(guide) {
  deleteConfirm.value = guide
}

async function confirmDelete() {
  if (!deleteConfirm.value) return
  try {
    const token = authStore.session?.access_token
    await guidesStore.deleteGuide(deleteConfirm.value.id, token)
    deleteConfirm.value = null
    fetchCurrentPage()
  } catch (err) {
    console.error('Delete failed:', err)
  }
}

function onFormSaved() {
  fetchCurrentPage()
  guidesStore.fetchTags()
}
</script>

<template>
  <div class="guides-view">
    <!-- Header -->
    <header class="guides-header">
      <div>
        <h1>Guides</h1>
        <p class="page-lead">Tutorials and articles to help you master Tennis Elbow 4.</p>
        <p class="page-intro">
          Whether you're setting up Tennis Elbow 4 for online play for the first time or looking to sharpen your
          competitive edge, this section covers both video tutorials and written articles. Topics range from initial
          mod installation and server connection, to gameplay mechanics like shot timing and surface adjustments, to
          tournament-specific guides for the XKT and WTSL tours. New guides are added as the community tests new
          strategies and the mod evolves — check back periodically or use the search and tag filters below to find
          exactly what you need.
        </p>
      </div>
      <button v-if="authStore.isAdmin" class="btn btn-primary" @click="openAddForm">
        <Plus :size="15" stroke-width="2.5" /> Add Guide
      </button>
    </header>

    <!-- Filters -->
    <div class="filters-section">
      <!-- Tag Filters -->
      <div class="tag-filters">
        <button
          v-for="tag in filterTags"
          :key="tag"
          type="button"
          class="chip"
          :aria-pressed="selectedTag === tag"
          @click="setTag(tag)"
        >
          {{ tag }}
        </button>
      </div>

      <!-- Type + Search Row -->
      <div class="filter-row">
        <div class="seg" role="group" aria-label="Guide type">
          <button type="button" :aria-pressed="selectedType === ''" @click="setType('')">All</button>
          <button type="button" :aria-pressed="selectedType === 'video'" @click="setType('video')">
            Video
          </button>
          <button type="button" :aria-pressed="selectedType === 'written'" @click="setType('written')">
            Article
          </button>
        </div>

        <div class="search-bar-wrapper">
          <span class="search-bar-icon"><Search :size="18" /></span>
          <input
            type="text"
            v-model="searchQuery"
            placeholder="Search guides..."
            aria-label="Search guides"
            class="search-bar-input"
          />
          <button v-if="searchQuery" class="search-bar-clear" @click="searchQuery = ''" title="Clear search" aria-label="Clear search">✕</button>
        </div>
      </div>
    </div>

    <!-- Guides Grid -->
    <div class="guides-grid" v-if="guidesStore.guides.length > 0">
      <GuideCard
        v-for="guide in guidesStore.guides"
        :key="guide.id"
        :guide="guide"
        @edit="handleEdit"
        @delete="handleDelete"
      />
    </div>

    <!-- Empty / Loading State -->
    <div v-else class="empty-state-dashed">
      <div v-if="guidesStore.loading || !guidesStore.loaded" class="loading-spinner-lg"></div>
      <div v-else class="no-results">
        <div class="empty-icon-wrapper">
          <BookMarked class="empty-icon" :size="48" :stroke-width="1.5" />
        </div>
        <h3>No guides found</h3>
        <p v-if="searchQuery || selectedTag !== 'All' || selectedType">Try adjusting your search or filters.</p>
        <p v-else>No guides available yet.</p>
      </div>
    </div>

    <!-- Pagination -->
    <div v-if="guidesStore.pagination.totalPages > 1" class="pagination-container">
      <div class="pagination-controls">
        <button
          class="page-btn nav-btn"
          :disabled="guidesStore.pagination.page <= 1"
          @click="goToPage(guidesStore.pagination.page - 1)"
          title="Previous page"
          aria-label="Previous page"
        >
          ‹
        </button>
        <template v-for="(p, idx) in pageNumbers" :key="idx">
          <span v-if="p === '...'" class="page-ellipsis">…</span>
          <button
            v-else
            class="page-btn"
            :class="{ active: p === guidesStore.pagination.page }"
            @click="goToPage(p)"
          >
            {{ p }}
          </button>
        </template>
        <button
          class="page-btn nav-btn"
          :disabled="guidesStore.pagination.page >= guidesStore.pagination.totalPages"
          @click="goToPage(guidesStore.pagination.page + 1)"
          title="Next page"
          aria-label="Next page"
        >
          ›
        </button>
      </div>
    </div>

    <!-- Guide Form Modal -->
    <GuideFormModal
      :visible="isFormOpen"
      :editGuide="editingGuide"
      @close="isFormOpen = false; editingGuide = null"
      @saved="onFormSaved"
    />

    <!-- Delete Confirmation Modal -->
    <div v-if="deleteConfirm" class="modal-overlay" @click.self="deleteConfirm = null" role="dialog" aria-modal="true" aria-label="Delete guide confirmation">
      <div class="delete-modal">
        <h3>Delete Guide</h3>
        <p>Are you sure you want to delete <strong>"{{ deleteConfirm.title }}"</strong>? This action cannot be undone.</p>
        <div class="delete-actions">
          <button class="btn btn-secondary" @click="deleteConfirm = null">Cancel</button>
          <button class="btn btn-danger" @click="confirmDelete">Delete</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.guides-view {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0;
  min-height: 100%;
}

/* Header */
.guides-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--space-6);
  flex-wrap: wrap;
  gap: var(--space-4);
}

/* Buttons — uses global .btn-primary from components.css */

/* Filters */
.filters-section {
  margin-bottom: var(--space-6);
}

.tag-filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-bottom: var(--space-4);
}

.filter-row {
  display: flex;
  gap: var(--space-3);
  align-items: center;
  flex-wrap: wrap;
}

/* Search Bar styling */
.search-bar-wrapper {
  position: relative;
  flex: 1;
}

.search-bar-icon {
  position: absolute;
  top: 50%;
  left: 12px;
  transform: translateY(-50%);
  color: var(--color-text-muted);
  pointer-events: none;
}

.search-bar-input {
  width: 100%;
  padding-left: var(--space-12);
}

.empty-icon-wrapper {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 80px;
  height: 80px;
  border-radius: 50%;
  background: var(--color-success-light); 
  color: var(--color-success);
  margin: 0 auto var(--space-4);
  box-shadow: 0 0 20px rgba(34, 197, 94, 0.2);
}

.empty-icon-wrapper {
  color: #4ade80;
  background: rgba(74, 222, 128, 0.1);
  box-shadow: 0 0 20px rgba(74, 222, 128, 0.15);
}

/* Grid */
.guides-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: var(--space-6);
}



/* Pagination — uses global classes from components.css */

/* Delete confirmation modal — uses global .modal-overlay from components.css */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(4px);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: var(--z-modal);
  padding: var(--space-4);
}

.delete-modal {
  background: var(--color-bg-primary);
  border-radius: var(--radius-lg);
  padding: var(--space-6);
  max-width: 420px;
  width: 100%;
  border: 1px solid var(--color-border);
  box-shadow: var(--shadow-xl);
}

.delete-modal h3 {
  margin: 0 0 var(--space-3) 0;
}

.delete-modal p {
  color: var(--color-text-secondary);
  margin: 0 0 var(--space-4) 0;
}

.delete-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-3);
}

/* Responsive */
@media (max-width: 640px) {
  .guides-grid {
    grid-template-columns: 1fr;
  }

  .filter-row {
    flex-direction: column;
    align-items: stretch;
  }

}
</style>
