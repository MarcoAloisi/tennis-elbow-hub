<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Maximize2, X } from 'lucide-vue-next'
import { apiUrl } from '@/config/api'
import { surfaceOf } from '@/utils/surface'
import { PRESSURE_LABEL, pressureOf } from '@/components/court/state'
import { lastPoint } from './lastPoint'
import GameLogButton from './GameLogButton.vue'
import type { GameServer } from '@/stores/scores'

const props = defineProps({
  server: {
    type: Object,
    required: true
  },
  // Replaces LIVE, e.g. "Replay".
  status: { type: String, default: '' },
  // Makes the whole card a button that puts the match on the live court.
  courtButton: { type: Boolean, default: false }
})

const emit = defineEmits(['select-player', 'open-match-detail', 'show-on-court'])

const isSinglesMatch = computed(() => {
  const mode = (props.server.game_info?.mode_display || '').toLowerCase()
  return !mode.includes('doubles')
})

function sideClickable(names) {
  return isSinglesMatch.value && Array.isArray(names) && names.length === 1
}

function onSelectPlayer(name, elo) {
  emit('select-player', { name, elo: typeof elo === 'number' ? elo : 0 })
}

function onOpenMatchDetail() {
  emit('open-match-detail', {
    matchId: props.server.match_id,
    player1: players.value.player1[0],
    player2: players.value.player2?.[0] ?? '',
  })
}

// ============ MATCH DURATION ============
const now = ref(Date.now())
let durationInterval = null

onMounted(() => {
  // Update "now" every 30 seconds for duration display
  durationInterval = setInterval(() => {
    now.value = Date.now()
  }, 30000)
})

onUnmounted(() => {
  if (durationInterval) clearInterval(durationInterval)
})

const matchDuration = computed(() => {
  if (!props.server.creation_time_ms || !props.server.is_started) return null
  
  // The feed sends creation_time_ms in seconds, despite its name. Convert only
  // here: the backend hashes the raw value into match_id.
  const creationTime = props.server.creation_time_ms * 1000
  const minValidTimestamp = 1577836800000 // Jan 1, 2020 in ms
  
  // If it's too small, it's likely not a Unix timestamp - skip display
  if (creationTime < minValidTimestamp) return null
  
  const elapsed = now.value - creationTime
  
  // If elapsed is negative or too large (> 24 hours), something is wrong
  if (elapsed < 0 || elapsed > 86400000) return null
  
  const minutes = Math.floor(elapsed / 60000)
  if (minutes < 1) return 'Just started'
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  return `${hours}h ${mins}m`
})


const surface = computed(() => surfaceOf(props.server))
const surfaceLabel = computed(() => {
  const label = surface.value
  if (label === 'unknown' && props.server.surface_display) return props.server.surface_display
  return label.charAt(0).toUpperCase() + label.slice(1)
})

// ITF limits: slow up to 29, fast from 45. Three words, so tournament names still fit on phones.
const paceLabel = computed(() => {
  const pace = props.server.court_pace
  if (typeof pace !== 'number') return ''
  if (pace < 30) return 'Slow'
  return pace < 45 ? 'Medium' : 'Fast'
})

// Parse player names from match_name. Doubles rooms are named
// "Host & Partner" (one team); the opposing team isn't named in the feed.
const players = computed(() => {
  const name = props.server.match_name || ''
  const splitSide = (raw) => (raw.includes('/') ? raw.split('/') : [raw])

  for (const sep of [' vs ', ' - ']) {
    if (name.includes(sep)) {
      const [p1Raw, p2Raw] = name.split(sep)
      return { player1: splitSide(p1Raw.trim()), player2: splitSide(p2Raw.trim()) }
    }
  }

  if (name.includes(' & ')) {
    return { player1: name.split(' & ').map((n) => n.trim()), player2: ['Opponents'] }
  }

  // Single player or unknown format
  return { player1: splitSide(name), player2: null }
})

// Score display for the grid, sourced from the server-parsed `live_state`
// (score_parser.py) instead of re-parsing the raw score string here.
// Falls back to empty sets/points and servingPlayer 0 when live_state is
// null (unparseable score) — matches today's worst case for an
// unparseable string.
const scoreDisplay = computed(() => {
  const state = props.server.live_state
  if (!state) {
    return { sets: [], points: { p1: '', p2: '' }, servingPlayer: 0 }
  }
  return {
    sets: state.sets.map(([p1, p2]) => ({ p1, p2 })),
    points: state.current_points
      ? { p1: state.current_points[0], p2: state.current_points[1] }
      : { p1: '', p2: '' },
    servingPlayer: state.server ?? 0,
  }
})

// The number that just went up stands out for a moment: a change nobody points at is a change nobody sees.
const JUST_SCORED_MS = 2500
const justScored = ref(null)
let scoredTimer = null
watch(scoreDisplay, (now, before) => {
  const last = lastPoint(before, now)
  if (!last) {
    // The number changed for another reason, such as back to zero after a game: it is no longer the one that went up
    if (JSON.stringify(now) !== JSON.stringify(before)) justScored.value = null
    return
  }
  clearTimeout(scoredTimer)
  justScored.value = last
  scoredTimer = setTimeout(() => { justScored.value = null }, JUST_SCORED_MS)
})
onUnmounted(() => clearTimeout(scoredTimer))
const scored = (side, at) => justScored.value?.side === side && justScored.value.at === at

// In the list only set and match points are called out. Break points come too often to mean anything there.
const bigPoint = computed(() => {
  const type = props.courtButton && pressureOf(props.server as GameServer)?.type
  return type === 'SP' || type === 'MP' ? PRESSURE_LABEL[type] : ''
})

// Live win probability {p1, p2} — null for doubles, bot opponents, or
// matches with 0 ELO on either side.
const winProbability = computed(() => props.server.win_probability)

// ============ H2H POPOVER ============
// Public breakdown of what produced the win% (H2H record + recent form),
// fetched lazily on first click and cached for the lifetime of this card.
const h2hOpen = ref(false)
const h2hLoading = ref(false)
const h2hError = ref('')
const h2hData = ref(null)

function toggleH2h() {
  if (h2hOpen.value) {
    h2hOpen.value = false
    return
  }
  h2hOpen.value = true
  if (h2hData.value || h2hLoading.value) return

  const playerA = players.value.player1[0]
  const playerB = players.value.player2?.[0]
  if (!playerA || !playerB) return

  h2hLoading.value = true
  h2hError.value = ''
  const params = new URLSearchParams({ player_a: playerA, player_b: playerB })
  if (props.server.surface_display) {
    params.set('surface', props.server.surface_display)
  }
  if (props.server.mod) {
    params.set('mod', props.server.mod)
  }

  fetch(apiUrl(`/api/scores/h2h?${params.toString()}`))
    .then((response) => {
      if (!response.ok) throw new Error('Request failed')
      return response.json()
    })
    .then((data) => {
      h2hData.value = data
    })
    .catch(() => {
      h2hError.value = 'Could not load head-to-head data.'
    })
    .finally(() => {
      h2hLoading.value = false
    })
}

// Modal (Teleported to body) instead of an inline popover: an
// absolutely-positioned popover inside the card overlapped neighboring
// cards in the grid whenever it was taller than the gap below it.
function onH2hKeydown(e) {
  if (e.key === 'Escape') h2hOpen.value = false
}

watch(h2hOpen, (open) => {
  if (open) {
    window.addEventListener('keydown', onH2hKeydown)
    document.body.style.overflow = 'hidden'
  } else {
    window.removeEventListener('keydown', onH2hKeydown)
    document.body.style.overflow = ''
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', onH2hKeydown)
  document.body.style.overflow = ''
})

// Format surface name
const surfaceDisplay = computed(() => {
  if (props.server.surface_display) return props.server.surface_display
  
  const name = props.server.surface_name || ''
  const map = {
    'BlueGreenCement': 'Hard Court',
    'Clay': 'Clay',
    'Grass': 'Grass',
    'Indoor': 'Indoor'
  }
  return map[name] || name
})

// Tournament name
const tournamentDisplay = computed(() => {
  if (props.server.tournament_display) return props.server.tournament_display
  const name = props.server.surface_name || ''
  return name.replace(/^\d+\s+/, '') // Fallback cleanup
})

// Mod display (e.g., "XKT v4.2d")
const modDisplay = computed(() => {
  const tagline = props.server.tag_line || ''
  // Basic cleanup if needed, but usually tag_line contains exactly what we want
  // E.g. "XKT v4.2d" or "TE4 v1.0"
  // If it's empty or irrelevant, return null
  if (!tagline || tagline === '0' || tagline === '0.0.0.0') return ''
  return tagline
})

// Sets format display
const setsDisplay = computed(() => {
  return props.server.game_info?.sets_display || ''
})

const isOnlineMode = computed(() => {
  const mode = props.server.game_info?.mode_display || ''
  return mode.trim().toLowerCase() === 'online'
})
</script>

<template>
  <article class="match-card" :class="{ 'is-live': server.is_started, selectable: courtButton && server.is_started }">
    <!-- Header -->
    <div class="match-header">
      <span v-if="status" class="state state-wait">{{ status }}</span>
      <span v-else-if="bigPoint" class="state state-big">{{ bigPoint }}</span>
      <span v-else-if="server.is_started" class="state state-live"><i class="live-dot"></i>LIVE</span>
      <span v-else class="state state-wait">Waiting</span>

      <span v-if="tournamentDisplay" class="tournament">{{ tournamentDisplay }}</span>
      <span v-else class="tournament">{{ surfaceDisplay }}</span>

      <span class="surface" :class="`surface-${surface}`" :title="paceLabel ? `Court pace ${server.court_pace}, higher is faster` : undefined">
        <i class="surface-chip"></i>{{ surfaceLabel }}<template v-if="paceLabel"> · {{ paceLabel }}<span class="sr-only"> court pace</span></template>
      </span>
    </div>

    <!-- Match Grid Layout -->
    <div class="match-grid">
      <div class="player-row">
        <div class="player-info">
          <div class="name-container">
            <span v-if="winProbability" class="winprob-marker winprob-marker-p1"></span>
            <div class="names-wrapper">
              <template v-for="(name, idx) in players.player1" :key="idx">
                <button
                  v-if="sideClickable(players.player1)"
                  type="button"
                  class="player-name clickable"
                  @click.stop="onSelectPlayer(name, server.elo)"
                >
                  {{ name }}
                </button>
                <span v-else class="player-name">{{ name }}</span>
              </template>
            </div>
            <span class="host-badge" title="Match host">Host</span>
          </div>
          <span class="player-elo">ELO {{ server.elo }}</span>
        </div>

        <div class="serving-column">
          <span v-if="scoreDisplay.servingPlayer === 1" class="serving-dot" role="img" aria-label="Serving"></span>
        </div>

        <div class="sets-column">
          <span v-for="(set, idx) in scoreDisplay.sets" :key="idx" class="set-score" :class="{ 'just-scored': idx === scoreDisplay.sets.length - 1 && scored(1, 'games') }">{{ set.p1 }}</span>
        </div>

        <div class="points-column" :class="{ 'has-points': server.is_started, 'just-scored': scored(1, 'points') }">
          <span class="point-score">{{ scoreDisplay.points.p1 }}</span>
        </div>
      </div>

      <div v-if="players.player2" class="player-row">
        <div class="player-info">
          <div class="name-container">
            <span v-if="winProbability" class="winprob-marker winprob-marker-p2"></span>
            <div class="names-wrapper">
              <template v-for="(name, idx) in players.player2" :key="idx">
                <button
                  v-if="sideClickable(players.player2)"
                  type="button"
                  class="player-name clickable"
                  @click.stop="onSelectPlayer(name, server.other_elo)"
                >
                  {{ name }}
                </button>
                <span v-else class="player-name">{{ name }}</span>
              </template>
            </div>
          </div>
          <!-- ponytail: doubles feed sends a fixed 3319 placeholder as other_elo -->
          <span v-if="isSinglesMatch" class="player-elo">ELO {{ server.other_elo }}</span>
        </div>

        <div class="serving-column">
          <span v-if="scoreDisplay.servingPlayer === 2" class="serving-dot" role="img" aria-label="Serving"></span>
        </div>

        <div class="sets-column">
          <span v-for="(set, idx) in scoreDisplay.sets" :key="idx" class="set-score" :class="{ 'just-scored': idx === scoreDisplay.sets.length - 1 && scored(2, 'games') }">{{ set.p2 }}</span>
        </div>

        <div class="points-column" :class="{ 'has-points': server.is_started, 'just-scored': scored(2, 'points') }">
          <span class="point-score">{{ scoreDisplay.points.p2 }}</span>
        </div>
      </div>

      <!-- Win probability: the marker next to each name and the two bar
           segments share a colour per player, so "which % belongs to whom"
           reads from colour, not position. Clicking opens the H2H dialog. -->
      <div v-if="winProbability" class="win-probability-container">
        <button
          type="button"
          class="win-probability-trigger"
          :aria-expanded="h2hOpen"
          @click.stop="toggleH2h"
        >
          <div class="win-probability-bar">
            <div class="win-probability-segment win-probability-segment-p1" :style="{ width: `${winProbability.p1 * 100}%` }"></div>
            <div class="win-probability-segment win-probability-segment-p2" :style="{ width: `${winProbability.p2 * 100}%` }"></div>
          </div>
          <div class="win-probability-labels">
            <span class="win-probability-label">{{ Math.round(winProbability.p1 * 100) }}%<span class="sr-only"> {{ players.player1[0] }},</span></span>
            <span class="win-probability-label">{{ 100 - Math.round(winProbability.p1 * 100) }}%<span class="sr-only"> {{ players.player2?.[0] }}. Win probability, open head-to-head</span></span>
          </div>
        </button>
      </div>
    </div>

    <Teleport to="body">
      <div v-if="h2hOpen" class="h2h-modal-backdrop" @click="h2hOpen = false">
        <div
          class="h2h-modal"
          role="dialog"
          aria-modal="true"
          :aria-label="`Head-to-head: ${players.player1[0]} vs ${players.player2?.[0]}`"
          @click.stop
        >
          <div class="h2h-modal-header">
            <span class="h2h-modal-title">{{ players.player1[0] }} <span class="h2h-modal-vs">vs</span> {{ players.player2?.[0] }}</span>
            <button type="button" class="h2h-modal-close" aria-label="Close" @click="h2hOpen = false"><X :size="20" aria-hidden="true" /></button>
          </div>
          <div v-if="h2hLoading" class="h2h-modal-status">Loading…</div>
          <div v-else-if="h2hError" class="h2h-modal-status">{{ h2hError }}</div>
          <template v-else-if="h2hData">
            <div class="h2h-modal-section">
              <span class="h2h-modal-section-title">Head-to-head</span>
              <span v-if="h2hData.h2h.total === 0">No prior matches found.</span>
              <span v-else>
                {{ players.player1[0] }} <strong>{{ h2hData.h2h.wins_a }}</strong> - <strong>{{ h2hData.h2h.wins_b }}</strong> {{ players.player2?.[0] }}
              </span>
              <span v-if="h2hData.h2h.specific_total > 0" class="h2h-modal-subline">
                On {{ server.surface_display }}: {{ h2hData.h2h.specific_wins_a }} - {{ h2hData.h2h.specific_wins_b }}
              </span>
            </div>
            <div class="h2h-modal-section">
              <span class="h2h-modal-section-title">Recent form (30d)</span>
              <span class="h2h-modal-form-row">
                <span class="winprob-marker winprob-marker-p1"></span>
                {{ players.player1[0] }}: {{ h2hData.form_a !== null ? Math.round(h2hData.form_a * 100) + '%' : 'No recent matches' }}
              </span>
              <span class="h2h-modal-form-row">
                <span class="winprob-marker winprob-marker-p2"></span>
                {{ players.player2?.[0] }}: {{ h2hData.form_b !== null ? Math.round(h2hData.form_b * 100) + '%' : 'No recent matches' }}
              </span>
            </div>
          </template>
        </div>
      </div>
    </Teleport>

    <!-- Footer -->
    <div class="match-footer">
      <div class="footer-tags">
        <span class="footer-tag">{{ server.game_info?.mode_display || 'Singles' }}</span>
        <span v-if="matchDuration" class="footer-tag" title="Match duration">{{ matchDuration }}</span>
        <span v-if="modDisplay" class="footer-tag">{{ modDisplay }}</span>
        <span v-if="setsDisplay" class="footer-tag">{{ setsDisplay }}</span>
      </div>

      <button
        v-if="courtButton && server.is_started"
        type="button"
        class="court-btn"
        :aria-label="`Show on court: ${server.match_name}`"
        @click="emit('show-on-court', server.match_id)"
      >
        <Maximize2 :size="16" aria-hidden="true" />Show on court
      </button>
      <GameLogButton
        v-if="isSinglesMatch && server.is_started"
        class="log-btn"
        :match-name="server.match_name"
        @click.stop="onOpenMatchDetail"
      />
    </div>
  </article>
</template>

<style scoped>
/* One calm ground for every match. The court is a 3px edge and a small label: the numbers never take its colour. */
.match-card {
  --tone: var(--color-text-secondary);
  /* Quieter than in the charts, so the bar does not outshine the score */
  --color-player-1: color-mix(in srgb, var(--color-text-secondary) 70%, var(--color-text-primary));
  --color-player-2: color-mix(in srgb, var(--color-text-secondary) 55%, var(--color-surface));
  min-width: 0; /* a long surface name must not widen the grid column */
  background: linear-gradient(var(--tone), var(--tone)) top / 100% 3px no-repeat, var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: 0 0 0 1px var(--color-border);
  padding: var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  font-variant-numeric: tabular-nums;
}

.match-card:has(.surface-hard) { --tone: var(--color-surface-hard); }
.match-card:has(.surface-clay) { --tone: var(--color-surface-clay); }
.match-card:has(.surface-grass) { --tone: var(--color-surface-grass); }
.match-card:has(.surface-indoor) { --tone: var(--color-surface-indoor); }

/* Header */
.match-header {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.state {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  flex: none;
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-xs);
  letter-spacing: var(--letter-spacing-wide);
}

.state-live {
  color: var(--color-brand-live);
}

.state-big {
  color: var(--color-break-point);
}

.state-wait {
  color: var(--color-text-muted);
  font-weight: var(--font-weight-semibold);
}

.live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-brand-live);
}

.tournament {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: var(--font-weight-medium);
}

.surface {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  flex: none;
  padding: 2px var(--space-2);
  color: color-mix(in srgb, var(--tone) 80%, var(--color-text-primary));
  background: color-mix(in srgb, var(--tone) 15%, transparent);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
}

.surface-chip {
  width: 10px;
  height: 10px;
  border-radius: 2px;
  background: var(--tone);
}

/* Match Grid */
.match-grid {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.player-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: 48px;
}

.player-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-width: 0;
  overflow: hidden;
}

.name-container {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}

.names-wrapper {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-width: 0;
}

.player-name {
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-base);
  color: var(--color-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: var(--line-height-tight);
}

button.player-name {
  background: none;
  border: none;
  padding: 0;
  margin: 0;
  font: inherit;
  font-weight: var(--font-weight-bold);
  color: inherit;
  text-align: left;
  cursor: pointer;
  max-width: 100%;
}

button.player-name.clickable:hover,
button.player-name.clickable:focus-visible {
  color: var(--color-brand-primary);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.player-elo {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.host-badge {
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-secondary);
  background: var(--color-bg-secondary);
  padding: 1px var(--space-2);
  border-radius: var(--radius-sm);
  flex-shrink: 0;
}

.serving-column {
  width: 14px;
  flex-shrink: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  margin-right: calc(var(--space-2) * -1);
}

.serving-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background-color: var(--color-ball);
}

.sets-column {
  display: flex;
  gap: var(--space-1);
}

.set-score {
  min-width: 28px;
  text-align: center;
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-muted);
  border-radius: var(--radius-sm);
}

/* The set being played reads with the points; the finished ones step back */
.set-score:last-child {
  color: var(--color-score);
}

.points-column {
  min-width: 44px;
  height: 36px;
  display: flex;
  justify-content: center;
  align-items: center;
  border-radius: var(--radius-md);
}

.points-column.has-points {
  background-color: var(--color-bg-secondary);
  color: var(--color-score);
}

/* Comes at once, leaves slowly */
.set-score,
.points-column {
  transition: color 600ms ease-out, background-color 600ms ease-out;
}

.set-score.just-scored,
.points-column.just-scored {
  color: var(--color-ball);
  transition: none;
}


.point-score {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
}

/* Win % marker: one colour per player, shared with the bar segments */
.winprob-marker {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.winprob-marker-p1 {
  background-color: var(--color-player-1);
}

.winprob-marker-p2 {
  background-color: var(--color-player-2);
}

.win-probability-container {
  position: relative;
  margin-top: var(--space-2);
}

.win-probability-trigger {
  display: block;
  width: 100%;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
  text-align: inherit;
  font: inherit;
  color: inherit;
}

.win-probability-labels {
  display: flex;
  justify-content: space-between;
  margin-top: var(--space-1);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.win-probability-trigger:hover .win-probability-labels {
  color: var(--color-text-primary);
}

.win-probability-bar {
  display: flex;
  height: 4px;
  border-radius: 2px;
  overflow: hidden;
}

.win-probability-segment {
  height: 100%;
  transition: width 0.4s cubic-bezier(0.23, 1, 0.32, 1);
}

.win-probability-segment-p1 {
  background-color: var(--color-player-1);
}

.win-probability-segment-p2 {
  background-color: var(--color-player-2);
}

/* H2H dialog, Teleported to <body> so it can't overlap neighbouring cards */
.h2h-modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: var(--space-4);
}

.h2h-modal {
  width: 100%;
  max-width: 360px;
  background: var(--color-bg-secondary);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-xl);
  padding: var(--space-4);
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.h2h-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-bottom: var(--space-3);
}

.h2h-modal-title {
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-base);
  color: var(--color-text-primary);
}

.h2h-modal-vs {
  font-weight: var(--font-weight-normal);
  color: var(--color-text-secondary);
  margin: 0 2px;
}

.h2h-modal-close {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text-secondary);
  cursor: pointer;
}

.h2h-modal-close:hover {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}

.h2h-modal-status {
  padding: var(--space-2) 0;
}

.h2h-modal-section {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.h2h-modal-section + .h2h-modal-section {
  margin-top: var(--space-4);
}

.h2h-modal-section-title {
  font-weight: var(--font-weight-bold);
  color: var(--color-text-primary);
}

.h2h-modal-subline {
  color: var(--color-text-secondary);
}

.h2h-modal-form-row {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}

/* Footer */
.match-footer {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 2px var(--space-2);
}

/* Two lines of tags are as tall as the button beside them, so the card does not grow. */
.footer-tags {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  column-gap: var(--space-2);
  min-width: 0;
  font-size: var(--font-size-sm);
  line-height: var(--line-height-tight);
  color: var(--color-text-muted);
}

.footer-tag:not(:last-child)::after {
  content: '·';
  margin-left: var(--space-2);
}

.log-btn {
  margin-left: auto;
  min-height: 36px;
  padding: 0 var(--space-3);
}

/* The court button stretches over the whole card. Names, win probability and Game log stay above it. */
.selectable {
  position: relative;
}

.selectable .player-name.clickable,
.selectable .win-probability-trigger,
.selectable .log-btn {
  position: relative;
  z-index: 1;
}

.selectable .court-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 32px;
  padding: 0 var(--space-2);
  margin-left: calc(var(--space-2) * -1);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
  background: transparent;
  cursor: pointer;
  outline-color: transparent !important; /* the focus ring goes around the card */
}

.court-btn::after {
  content: '';
  position: absolute;
  inset: 0;
  border: 1px solid transparent;
  border-radius: var(--radius-lg);
  transition: border-color var(--transition-fast);
}

.court-btn:hover::after {
  border-color: var(--color-border-hover);
}

.court-btn:focus-visible::after {
  outline: 2px solid var(--color-brand-primary);
  outline-offset: 2px;
}

/* Tags on the first line, both buttons on the second. */
.selectable .match-footer {
  flex-wrap: wrap;
}

.selectable .footer-tags {
  flex-basis: 100%;
}
</style>
