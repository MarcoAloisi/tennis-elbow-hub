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
        <h1>Match Log Analysis</h1>
        <p class="page-lead">Upload your Tennis Elbow 4 match logs for detailed statistics</p>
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
      <FileUploader 
        :is-loading="store.isLoading"
        title="Load Match Log files"
        @upload="handleUpload"
      />
      
      <div class="help-card">
        <div class="help-title">
            Where to find your match logs?
        </div>
        <div class="help-content">
            <div class="method">
                <span class="method-label">In-Game (Easiest):</span>
                <p>Go to <strong>Settings › Training Club › Match Logs</strong>. This will open the folder containing your logs.</p>
            </div>
            <div class="method">
                <span class="method-label">Manual Path:</span>
                <p>Navigate to: <code>%AppData%\LocalLow\Mana Games\Tennis Elbow 4\Profiles\</code></p>
                <p class="method-note">Inside, open your profile folder (e.g., <strong>XKT</strong> or <strong>WTSL</strong>) to find the HTML files.</p>
            </div>
        </div>
      </div>

      <section class="page-about" aria-labelledby="about-analysis">
        <h2 id="about-analysis">What you get</h2>
        <p>
          Match Log Analysis turns the raw HTML files Tennis Elbow 4 generates after each online match into readable
          stats: radar charts comparing your shot selection and error rate, win/loss breakdowns by surface and
          opponent, and head-to-head history if you've played someone before. Your files are uploaded to
          our server, which reads them to produce the statistics and does not save them to our database.
          Upload one file for a single-match breakdown, or several at once to see trends across a session.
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
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: 600px;
  margin: 0 auto;
}

.help-card {
  margin-top: var(--space-6);
  background: var(--color-bg-secondary);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-4);
  max-width: 100%;
  width: 100%;
}

.help-title {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-weight: var(--font-weight-bold);
  margin-bottom: var(--space-3);
  color: var(--color-text-primary);
}

.help-content {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.method p {
    margin: var(--space-1) 0 0;
}

.method-label {
    font-weight: var(--font-weight-medium);
    color: var(--color-text-primary);
}

.method-note {
    font-size: var(--font-size-xs);
    font-style: italic;
    margin-top: var(--space-1) !important;
}

code {
    background: var(--color-bg-primary);
    padding: 2px var(--space-2);
    border-radius: var(--radius-sm);
    font-family: var(--font-mono);
    word-break: break-all;
}

/* Analysis Results */
.analysis-results {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
}
</style>
