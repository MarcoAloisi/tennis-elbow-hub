<script setup lang="ts">
import { ref, watch } from 'vue'
import { useAnalysisStore } from '@/stores/analysis'
import FileUploader from '@/components/analysis/FileUploader.vue'
import ErrorAlert from '@/components/common/ErrorAlert.vue'
import PlayerSelectionModal from '@/components/common/PlayerSelectionModal.vue'
import MatchDashboard from '@/components/analysis/MatchDashboard.vue'
import MatchDetail from '@/components/analysis/MatchDetail.vue'

const store = useAnalysisStore()
const viewMode = ref('dashboard') // 'dashboard' or 'detail'
const showIdentityModal = ref(false)

// Watch for match loading to trigger identity check
watch(() => store.hasMatches, (hasMatches) => {
    if (hasMatches && !store.isIdentityConfirmed) {
        showIdentityModal.value = true
    }
}, { immediate: true })

function handleIdentityConfirm(aliases) {
    store.setIdentifiedPlayers(aliases)
    showIdentityModal.value = false
}

// Watch for match selection to switch view
function openMatch(index) {
  store.selectMatch(index)
  viewMode.value = 'detail'
}

function backToDashboard() {
  viewMode.value = 'dashboard'
}

async function handleUpload(files: File[]) {
  try {
    await store.uploadAndAnalyze(files)
  } catch (e) {
    // Error is already in store
  }
}
</script>

<template>
  <div class="analysis-view">
    <!-- Header -->
    <div class="page-header">
      <div class="header-content">
        <h1>Match analysis</h1>
      </div>
    </div>

    <PlayerSelectionModal 
        :isOpen="showIdentityModal"
        :players="store.allPlayerNames"
        :initialSelected="store.userAliases"
        @confirm="handleIdentityConfirm"
        @cancel="showIdentityModal = false"
    />

    <!-- Error Alert -->
    <ErrorAlert 
      v-if="store.error"
      :message="store.error"
      @dismiss="store.clearError()"
    />

    <!-- Upload Section (shown when no analysis) -->
    <div v-if="!store.hasMatches" class="upload-section">
      <div>
        <FileUploader :is-loading="store.isLoading" @upload="handleUpload" />
        <p class="help">
          You get your serve, return, rally and point statistics, your results against each opponent and
          how they change over time. Our server reads the files and does not save them.
        </p>
      </div>

      <section>
        <h2>Where to find your match logs</h2>
        <p class="help">
          In the game, open <strong>Settings</strong>, <strong>Training Club</strong> and
          <strong>Match Logs</strong>. The folder with your logs opens.
        </p>
        <p class="help">
          You can also open this folder on your computer and then the one of your profile, for example XKT:
          <code>%USERPROFILE%\AppData\LocalLow\Mana Games\Tennis Elbow 4\Profiles</code>
        </p>
      </section>
    </div>

    <!-- Analysis Results -->
    <div v-else class="analysis-results">
        
      <!-- DASHBOARD MODE -->
      <MatchDashboard 
        v-if="viewMode === 'dashboard'" 
        @openMatch="openMatch" 
        @openIdentityModal="showIdentityModal = true" 
        @back="store.clearAnalysis" 
      />

      <!-- DETAIL MODE -->
      <MatchDetail 
        v-else 
        @back="backToDashboard" 
      />
      </div>
  </div>
</template>

<style scoped>
.analysis-view {
  min-height: 100%;
}

.page-header {
  margin-bottom: var(--space-8);
}

.upload-section {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr));
  gap: var(--space-8);
}

.help {
  margin-top: var(--space-3);
  color: var(--color-text-secondary);
}

.upload-section > div > .help {
  margin-top: var(--space-6);
}

.help strong {
  color: var(--color-text-primary);
}

code {
  display: block;
  margin-top: var(--space-2);
  padding: var(--space-3);
  background: var(--color-bg-card);
  border-radius: var(--radius-md);
  font-family: var(--font-mono);
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
}

/* Analysis Results */
.analysis-results {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
}
</style>
