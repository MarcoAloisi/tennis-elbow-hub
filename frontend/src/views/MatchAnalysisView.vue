<script setup lang="ts">
import { ref, watch } from 'vue'
import { useAnalysisStore } from '@/stores/analysis'
import FileUploader from '@/components/analysis/FileUploader.vue'
import ErrorAlert from '@/components/common/ErrorAlert.vue'
import PlayerSelectionModal from '@/components/common/PlayerSelectionModal.vue'
import MatchDashboard from '@/components/analysis/MatchDashboard.vue'
import MatchDetail from '@/components/analysis/MatchDetail.vue'
import { CircleHelp } from 'lucide-vue-next'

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
        <p class="page-intro">
          Match Log Analysis turns the raw HTML files Tennis Elbow 4 generates after each online match into readable
          stats: radar charts comparing your shot selection and error rate, win/loss breakdowns by surface and
          opponent, and head-to-head history if you've played someone before. Your files are uploaded to
          our server, which reads them to produce the statistics and does not save them to our database.
          Upload one file for a single-match breakdown, or several at once to see trends across a session.
        </p>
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
      type="error"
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
            <span class="icon"><CircleHelp :size="20" class="help-icon-color" /></span> Where to find your match logs?
        </div>
        <div class="help-content">
            <div class="method">
                <span class="method-label">In-Game (Easiest):</span>
                <p>Go to <strong>Settings ➝ Training Club ➝ Match Logs</strong>. This will open the folder containing your logs.</p>
            </div>
            <div class="method">
                <span class="method-label">Manual Path:</span>
                <p>Navigate to: <code>%AppData%\LocalLow\Mana Games\Tennis Elbow 4\Profiles\</code></p>
                <p class="method-note">Inside, open your profile folder (e.g., <strong>XKT</strong> or <strong>WTSL</strong>) to find the HTML files.</p>
            </div>
        </div>
      </div>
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
    opacity: 0.8;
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

/* Tabs */

/* Category Filter */

/* ML Section */

/* Dashboard Styles */
.dashboard-container {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
}

/* NEW STYLES */

/* Table Cell Styles */

/* ============================================
   MODERN STATS SECTION WITH TABS
   ============================================ */

/* Tab Navigation */

/* Tab Content */

/* Panel Header */

/* Stats Grids */

/* Stat Items */

/* Expanded Stats */

/* Coming Soon Panels */

/* Coming Soon Placeholders */

.help-icon-color {
    color: var(--color-brand-primary);
}

/* Btn Ghost Style */

/* ============================================
   PERCENTAGE COLOR CLASSES
   ============================================ */

.pct-danger {
    color: var(--color-pct-danger) !important;  /* Red for 0-30% */
}

.pct-warning {
    color: var(--color-pct-warning) !important;  /* Orange for 31-49% */
}

.pct-neutral {
    color: var(--color-text-primary) !important;  /* Default for 50-60% */
}

.pct-good {
    color: var(--color-pct-good) !important;  /* Green for 61-89% */
}

.pct-excellent {
    color: var(--color-brand-primary) !important;  /* Neon yellow-green for 90%+ */
}

.pct-excellent {
    color: var(--color-pct-excellent) !important;  /* Neon in dark mode */
}

/* ============================================
   HEADER LAYOUT
   ============================================ */

/* Sortable Table Header */

/* Sort Button */

/* Toggle Switch */

/* Identity Button */

/* Date Separator */

/* Ensure filters-bar wraps nicely */

/* Dark mode text fixes */
</style>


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
    opacity: 0.8;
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

/* Tabs */

/* Category Filter */

/* ML Section */

/* Dashboard Styles */
.dashboard-container {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
}

/* NEW STYLES */

/* Table Cell Styles */

/* ============================================
   MODERN STATS SECTION WITH TABS
   ============================================ */

/* Tab Navigation */

/* Tab Content */

/* Panel Header */

/* Stats Grids */

/* Stat Items */

/* Expanded Stats */

/* Coming Soon Panels */

/* Btn Ghost Style */

/* ============================================
   PERCENTAGE COLOR CLASSES
   ============================================ */

.pct-danger {
    color: var(--color-pct-danger) !important;  /* Red for 0-30% */
}

.pct-warning {
    color: #f97316 !important;  /* Orange for 31-49% */
}

.pct-neutral {
    color: var(--color-text-primary) !important;  /* Default for 50-60% */
}

.pct-good {
    color: var(--color-success) !important;  /* Green for 61-89% */
}

.pct-excellent {
    color: var(--color-brand-primary) !important;  /* Neon yellow-green for 90%+ */
}

.pct-excellent {
    color: #D4FF5F !important;  /* Neon in dark mode */
}

/* ============================================
   HEADER LAYOUT
   ============================================ */

/* Sortable Table Header */

/* Sort Button */

/* Toggle Switch */

/* Identity Button */

/* Date Separator */

/* Ensure filters-bar wraps nicely */

/* Dark mode text fixes */
</style>

