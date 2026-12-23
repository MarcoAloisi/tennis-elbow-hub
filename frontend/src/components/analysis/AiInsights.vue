<script setup lang="ts">
import { ref, computed } from 'vue'
import { Sparkles, RefreshCw, TriangleAlert } from 'lucide-vue-next'
import { apiUrl } from '@/config/api'
import { useAnalysisStore } from '@/stores/analysis'

const store = useAnalysisStore()

const isLoading = ref(false)
const analysis = ref<any>(null)
const errorMsg = ref('')
const hasAnalyzed = ref(false)

async function requestAnalysis() {
  isLoading.value = true
  errorMsg.value = ''

  try {
    const match = store.currentMatch
    if (!match) {
      errorMsg.value = 'No match selected'
      return
    }

    const userName = store.mainPlayerName || match.player1?.name || 'Player'

    const payload = {
      info: match.info,
      player1: match.player1,
      player2: match.player2,
      userName
    }

    const response = await fetch(apiUrl('/api/analysis/ai-insights'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })

    const data = await response.json()

    if (data.success) {
      try {
        // Strip out any markdown code blocks the LLM might have incorrectly wrapped it in
        let jsonStr = data.analysis.trim()
        if (jsonStr.startsWith('```json')) {
          jsonStr = jsonStr.substring(7)
        }
        if (jsonStr.startsWith('```')) {
          jsonStr = jsonStr.substring(3)
        }
        if (jsonStr.endsWith('```')) {
          jsonStr = jsonStr.substring(0, jsonStr.length - 3)
        }
        
        analysis.value = JSON.parse(jsonStr.trim())
        hasAnalyzed.value = true
      } catch (err) {
        console.error("Failed to parse JSON:", data.analysis, err)
        errorMsg.value = 'Failed to interpret AI response. Please try again.'
      }
    } else {
      errorMsg.value = data.error || 'Analysis failed'
    }
  } catch (e: any) {
    errorMsg.value = e.message || 'Network error. Please try again.'
  } finally {
    isLoading.value = false
  }
}

// The result goes into v-html. The model repeats player names, which whoever wrote
// the match log controls, so its text is escaped before any tag is added.
const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }

function formatContent(text: string): string {
  return text
    .replace(/[&<>"]/g, (char) => HTML_ESCAPES[char])
    // Remove isolated ** on their own lines (which AI sometimes outputs to wrap sections)
    .replace(/^\s*\*\*\s*$/gm, '')
    // Remove stray ** at the very start or end of the text block
    .replace(/^\s*\*\*\s*/g, '')
    .replace(/\s*\*\*\s*$/g, '')
    // Bold: **text** (supports multi-line)
    .replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>')
    // Bullet list items: - text or * text or • text
    .replace(/^[-*•]\s+(.+)$/gm, '<div class="ai-bullet-item"><span class="ai-bullet-dot"></span><span class="ai-bullet-text">$1</span></div>')
    // Numbered list items: 1. text
    .replace(/^(\d+)\.\s+(.+)$/gm, '<div class="ai-bullet-item"><span class="ai-num">$1.</span><span class="ai-bullet-text">$2</span></div>')
    // Paragraphs (double newlines)
    .replace(/\n\n/g, '</p><p>')
    // Single newlines (not inside bullet items)
    .replace(/\n/g, '<br>')
}
</script>

<template>
  <div class="ai-section">
    <!-- Initial state -->
    <div v-if="!hasAnalyzed && !isLoading" class="ai-prompt-card">
      <h3>AI Match Coach</h3>
      <p>Get personalized coaching insights for this match. Our AI will analyze your performance and provide actionable feedback.</p>
      <button class="btn btn-primary btn-lg" @click="requestAnalysis" :disabled="isLoading">
        <Sparkles :size="16" aria-hidden="true" />
        Get AI Analysis
      </button>
      <div v-if="errorMsg" class="ai-error alert-error" role="alert">
        <TriangleAlert :size="16" aria-hidden="true" />
        {{ errorMsg }}
        <button class="retry-link" @click="requestAnalysis">Try Again</button>
      </div>
    </div>

    <!-- Loading state -->
    <div v-if="isLoading" class="ai-loading-card">
      <div class="ai-spinner"></div>
      <p class="loading-text">Analyzing your match...</p>
      <p class="loading-sub">This may take a moment</p>
    </div>

    <!-- Analysis result -->
    <div v-if="hasAnalyzed && !isLoading" class="ai-result-card">
      <div class="ai-result-header">
        <div class="ai-result-title">
          <h3>AI Coach Analysis</h3>
        </div>
        <button class="btn btn-ghost btn-sm" @click="requestAnalysis" title="Re-analyze" aria-label="Re-analyze">
          <RefreshCw :size="16" aria-hidden="true" />
        </button>
      </div>

      <div v-if="analysis" class="ai-sections">
        
        <!-- Match Summary -->
        <div v-if="analysis.match_summary" class="ai-section-card" style="--section-color: var(--color-accent)">
          <div class="section-header">
            <h4>Match Summary</h4>
          </div>
          <div class="section-body" v-html="formatContent(analysis.match_summary)"></div>
        </div>

        <!-- Strengths -->
        <div v-if="analysis.strengths?.length" class="ai-section-card" style="--section-color: var(--color-success)">
          <div class="section-header">
            <h4>Strengths</h4>
          </div>
          <div class="section-body">
            <div v-for="(item, idx) in analysis.strengths" :key="idx" class="ai-bullet-item mb-2">
              <span class="ai-bullet-dot"></span>
              <span class="ai-bullet-text">
                <strong style="color: var(--color-text-primary);">{{ item.title }}</strong>: <span v-html="formatContent(item.explanation)"></span>
              </span>
            </div>
          </div>
        </div>

        <!-- Areas for Improvement -->
        <div v-if="analysis.areas_for_improvement?.length" class="ai-section-card" style="--section-color: var(--color-warning)">
          <div class="section-header">
            <h4>Areas for Improvement</h4>
          </div>
          <div class="section-body">
            <div v-for="(item, idx) in analysis.areas_for_improvement" :key="idx" class="ai-bullet-item mb-2">
              <span class="ai-bullet-dot"></span>
              <span class="ai-bullet-text">
                <strong style="color: var(--color-text-primary);">{{ item.title }}</strong>: <span v-html="formatContent(item.explanation)"></span>
              </span>
            </div>
          </div>
        </div>

        <!-- Tactical Insights -->
        <div v-if="analysis.tactical_insights?.length" class="ai-section-card" style="--section-color: var(--color-accent)">
          <div class="section-header">
            <h4>Tactical Insights</h4>
          </div>
          <div class="section-body">
            <div v-for="(item, idx) in analysis.tactical_insights" :key="idx" class="ai-bullet-item mb-2">
              <span class="ai-bullet-dot"></span>
              <span class="ai-bullet-text">
                <strong style="color: var(--color-text-primary);">{{ item.title }}</strong>: <span v-html="formatContent(item.explanation)"></span>
              </span>
            </div>
          </div>
        </div>

        <!-- Key Takeaways -->
        <div v-if="analysis.key_takeaways?.length" class="ai-section-card" style="--section-color: var(--color-success)">
          <div class="section-header">
            <h4>Key Takeaways</h4>
          </div>
          <div class="section-body">
            <div v-for="(item, idx) in analysis.key_takeaways" :key="idx" class="ai-bullet-item mb-2">
              <span class="ai-bullet-dot"></span>
              <span class="ai-bullet-text" v-html="formatContent(item)"></span>
            </div>
          </div>
        </div>

      </div>

      <div v-if="errorMsg" class="ai-error alert-error" role="alert">
        <TriangleAlert :size="16" aria-hidden="true" />
        {{ errorMsg }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.ai-section {
  margin-top: var(--space-4);
}

.ai-prompt-card {
  background: var(--color-bg-secondary);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-8);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
}

.ai-prompt-card h3 {
  margin: 0;
}

.ai-prompt-card p {
  color: var(--color-text-secondary);
  max-width: 450px;
  margin: 0;
  font-size: var(--font-size-sm);
}

/* Loading */
.ai-loading-card {
  background: var(--color-bg-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-12);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
}

.ai-spinner {
  width: 40px;
  height: 40px;
  border: 3px solid var(--color-border);
  border-top-color: var(--color-accent);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.loading-text {
  font-weight: var(--font-weight-medium);
  margin: 0;
}

.loading-sub {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  margin: 0;
}

/* Result */
.ai-result-card {
  background: var(--color-bg-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.ai-result-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--space-4) var(--space-6);
  background: var(--color-bg-secondary);
  border-bottom: 1px solid var(--color-border);
}

.ai-result-title {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--color-accent);
}

.ai-result-title h3 {
  margin: 0;
}

/* Sections */
.ai-sections {
  padding: var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.ai-section-card {
  background: var(--color-bg-secondary);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.section-header {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
}

.section-header h4 {
  margin: 0;
}

.section-body {
  padding: var(--space-4);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-relaxed);
  color: var(--color-text-secondary);
}

.section-body :deep(strong) {
  color: var(--color-text-primary);
}

.section-body :deep(p) {
  margin: var(--space-1) 0;
}

.section-body :deep(.ai-bullet-item) {
  display: flex;
  gap: var(--space-2);
  margin: var(--space-2) 0;
  align-items: flex-start;
}

.section-body :deep(.ai-bullet-dot) {
  width: 6px;
  height: 6px;
  min-width: 6px;
  border-radius: 50%;
  background: var(--section-color);
  margin-top: var(--space-2);
}

.section-body :deep(.ai-num) {
  color: var(--section-color);
  font-weight: var(--font-weight-bold);
  min-width: 20px;
}

.section-body :deep(.ai-bullet-text) {
  flex: 1;
}

/* Error */
.ai-error {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-3);
}

.retry-link {
  color: inherit;
  text-decoration: underline;
  cursor: pointer;
  font-size: var(--font-size-sm);
}
</style>
