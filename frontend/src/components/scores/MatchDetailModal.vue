<script setup lang="ts">
import { computed, nextTick, ref, toRef, watch } from 'vue'
import { apiUrl } from '@/config/api'
import { useModalAccessibility } from '@/composables/useModalAccessibility'
import LoadingSpinner from '@/components/common/LoadingSpinner.vue'
import GameRail from './GameRail.vue'
import GamesChart from './GamesChart.vue'
import type { GameServer, MatchRef } from '@/stores/scores'
import { buildSets, gameResult, isBreak, isMatchOver, logStats, pointSteps, showPoint, type GameEntry, type LogGame, type Side } from '@/utils/gameLog'
import { X } from 'lucide-vue-next'

const props = defineProps<{ open: boolean; match: MatchRef | null; liveServer?: GameServer }>()
const emit = defineEmits<{ close: [] }>()

useModalAccessibility(toRef(props, 'open'), { onClose: () => emit('close'), containerSelector: '#match-detail-dialog' })

const sides: Side[] = [1, 2]
const panelId = 'match-detail-panel'
const games = ref<GameEntry[]>([])
const isLoading = ref(false)
const hasError = ref(false)
const selectedSet = ref<number | null>(null)
const selectedGame = ref<string | null>(null)
let requestId = 0

async function load(matchId: string) {
  const id = ++requestId
  isLoading.value = true
  try {
    const res = await fetch(apiUrl(`/api/scores/${encodeURIComponent(matchId)}/games`))
    if (!res.ok) throw new Error(`Request failed: ${res.status}`)
    const data: GameEntry[] = await res.json()
    if (id !== requestId) return
    games.value = data
    hasError.value = false
  } catch {
    if (id !== requestId) return
    if (!games.value.length) hasError.value = true
  } finally {
    if (id === requestId) isLoading.value = false
  }
}

watch(
  () => [props.open, props.match?.matchId, props.liveServer?.score] as const,
  ([open, matchId], previous) => {
    if (!open || !matchId) {
      requestId++
      isLoading.value = false
      return
    }
    if (!previous || previous[0] !== open || previous[1] !== matchId) {
      games.value = []
      hasError.value = false
      selectedSet.value = null
      selectedGame.value = null
    }
    load(matchId)
  },
  { immediate: true },
)

const liveState = computed(() => {
  const server = props.liveServer
  const state = server?.live_state
  if (!server || !state || isMatchOver(state.sets_won, server.game_info.nb_set)) return null
  return state
})
const names = computed<[string, string]>(() => [props.match?.player1 ?? '', props.match?.player2 ?? ''])
const liveSide = computed<Side | null>(() => (liveState.value?.server === 1 || liveState.value?.server === 2 ? liveState.value.server : null))

const sets = computed(() => {
  const state = liveState.value
  return buildSets(games.value, state ? { setNumber: state.sets_won[0] + state.sets_won[1] + 1, score: state.current_set_games } : null)
})

const livePoints = computed(() => liveState.value?.current_points?.map(showPoint) ?? null)

/** Every game of the match, the one being played included. */
const log = computed<LogGame[]>(() => {
  const all: LogGame[] = games.value.map((g) => ({
    key: `${g.set_number}-${g.game_number}`,
    set: g.set_number,
    game: g.game_number,
    steps: pointSteps(g.points ?? [], g.is_tiebreak, g.winner),
    score: [g.p1_games, g.p2_games],
    server: g.server,
    winner: g.winner,
    isTiebreak: g.is_tiebreak,
    broke: isBreak(g),
  }))
  const state = liveState.value
  if (!state) return all
  const set = state.sets_won[0] + state.sets_won[1] + 1
  const game = state.current_set_games[0] + state.current_set_games[1] + 1
  // The log can be ahead of the score for a moment: then this game is already in it.
  if (all.some((g) => g.set === set && g.game === game)) return all
  return [...all, {
    key: `${set}-${game}`,
    set,
    game,
    steps: pointSteps(props.liveServer?.point_trail ?? [], state.is_tiebreak, null),
    score: [...state.current_set_games],
    server: liveSide.value,
    winner: null,
    isTiebreak: state.is_tiebreak,
    broke: false,
  }]
})
const activeSet = computed(() => sets.value.find((s) => s.setNumber === selectedSet.value) ?? sets.value[sets.value.length - 1])
const setGames = computed(() => log.value.filter((g) => g.set === activeSet.value?.setNumber))
/** The chosen game, or the last one: with the match on, that is the one being played. */
const chosen = computed(() => setGames.value.find((g) => g.key === selectedGame.value) ?? setGames.value[setGames.value.length - 1])
const isBehind = computed(() => !!liveState.value && chosen.value?.winner !== null)
const stats = computed(() => logStats(log.value))
const rows = computed(() => {
  const s = stats.value
  const all = [
    { label: 'Points won', values: s.points.map(String), share: s.points },
    { label: 'Break points won', values: sides.map((i) => `${s.breaks[i - 1]}/${Math.max(s.chances[i - 1], s.breaks[i - 1])}`), share: s.breaks },
  ]
  const last = { label: 'Last 10 points', values: s.last.map(String), share: s.last }
  // With the match on, who is on top right now comes first. Below ten points it says the same as the total.
  if (s.points[0] + s.points[1] <= 10) return s.points[0] + s.points[1] ? all : []
  return liveState.value ? [last, ...all] : [...all, last]
})

function pickSet(set: number) {
  selectedSet.value = set
  selectedGame.value = null
}
function backToLive() {
  selectedSet.value = selectedGame.value = null
}

function onTabKeydown(event: KeyboardEvent) {
  const count = sets.value.length
  const current = sets.value.findIndex((s) => s.setNumber === activeSet.value?.setNumber)
  let next: number
  if (event.key === 'ArrowRight') next = (current + 1) % count
  else if (event.key === 'ArrowLeft') next = (current - 1 + count) % count
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = count - 1
  else return
  event.preventDefault()
  const tablist = event.currentTarget as HTMLElement
  pickSet(sets.value[next].setNumber)
  nextTick(() => tablist.querySelector<HTMLElement>('[aria-selected="true"]')?.focus())
}
</script>

<template>
  <div
    v-if="open && match"
    id="match-detail-dialog"
    class="modal-overlay log-overlay"
    role="dialog"
    aria-modal="true"
    aria-labelledby="log-title"
    @click.self="emit('close')"
  >
    <div class="log">
      <header class="log-header">
        <h2 id="log-title">Game log<span class="sr-only">: {{ match.player1 }} vs {{ match.player2 }}</span></h2>
        <span v-if="liveState" class="live"><span class="live-dot" aria-hidden="true"></span>Live</span>
        <button type="button" class="close" aria-label="Close" @click="emit('close')"><X :size="20" /></button>
      </header>

      <div class="log-body">
        <div v-if="isLoading && !games.length && !liveState" class="status">
          <LoadingSpinner size="md" />
          <p>Loading game log…</p>
        </div>

        <template v-else-if="activeSet">
          <table class="board">
            <thead class="sr-only">
              <tr><th scope="col">Player</th><th v-for="set in sets" :key="set.setNumber" scope="col">Set {{ set.setNumber }}</th><th v-if="livePoints" scope="col">Points</th></tr>
            </thead>
            <tbody>
              <tr v-for="side in sides" :key="side">
                <th scope="row">
                  <span class="who"><i class="mark" :class="`mark-${side}`" aria-hidden="true"></i><span class="who-name">{{ names[side - 1] }}</span><i v-if="liveSide === side" class="ball" role="img" :aria-label="`${names[side - 1]} serving`"></i></span>
                </th>
                <td v-for="set in sets" :key="set.setNumber" :class="{ now: set.live, won: !set.live && set.score[side - 1] > set.score[2 - side] }">{{ set.score[side - 1] }}</td>
                <td v-if="livePoints" class="points"><span>{{ livePoints[side - 1] }}</span></td>
              </tr>
            </tbody>
          </table>

          <div v-if="sets.length > 1" class="seg set-tabs" role="tablist" aria-label="Sets" @keydown="onTabKeydown">
            <button
              v-for="set in sets"
              :id="`match-detail-tab-${set.setNumber}`"
              :key="set.setNumber"
              type="button"
              role="tab"
              :aria-selected="set.setNumber === activeSet.setNumber"
              :aria-controls="panelId"
              :tabindex="set.setNumber === activeSet.setNumber ? 0 : -1"
              @click="pickSet(set.setNumber)"
            >
              Set {{ set.setNumber }} <span>{{ set.score[0] }}-{{ set.score[1] }}</span>
            </button>
          </div>

          <div :id="panelId" class="panel" :role="sets.length > 1 ? 'tabpanel' : undefined" :aria-labelledby="sets.length > 1 ? `match-detail-tab-${activeSet.setNumber}` : undefined">
            <GamesChart :games="setGames" :names="names" :selected="chosen?.key ?? null" @select="selectedGame = $event" />

            <section v-if="chosen" class="chosen">
              <h3>
                <span v-if="!chosen.winner" class="live-dot" aria-hidden="true"></span>{{ gameResult(chosen, names) }}
                <span class="chosen-score">{{ chosen.score[0] }}-{{ chosen.score[1] }}</span>
                <button v-if="isBehind" type="button" class="btn btn-tinted btn-sm to-live" @click="backToLive">Back to live</button>
              </h3>
              <GameRail v-if="chosen.steps.length" :steps="chosen.steps" :names="names" :is-break="chosen.broke" />
              <p v-else class="waiting">Waiting for the first point.</p>
            </section>
          </div>

          <dl v-if="rows.length" class="stats">
            <div v-for="row in rows" :key="row.label" class="stat">
              <dt>{{ row.label }}</dt>
              <dd>{{ row.values[0] }}<span class="sr-only"> {{ names[0] }}</span></dd>
              <dd class="stat-2">{{ row.values[1] }}<span class="sr-only"> {{ names[1] }}</span></dd>
              <span class="meter" aria-hidden="true"><i :style="{ flexGrow: row.share[0] }"></i><i :style="{ flexGrow: row.share[1] }"></i></span>
            </div>
          </dl>
        </template>

        <p v-else-if="hasError" class="status error">Could not load the game log.</p>
        <p v-else class="status">No game history recorded for this match.</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.log {
  --log-1: var(--color-player-1);
  --log-2: var(--color-log-player-2);
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 640px;
  max-height: 88vh;
  overflow: hidden;
  background: var(--color-bg-secondary);
  border-radius: var(--radius-lg);
}

.log-header {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-3) 0 var(--space-6);
}

.log-header h2 {
  margin: 0;
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-secondary);
}

.live {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  color: var(--color-brand-live);
}

.close {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  margin-left: auto;
  border-radius: var(--radius-md);
  color: var(--color-text-secondary);
  background: transparent;
  cursor: pointer;
}

.close:hover {
  color: var(--color-text-primary);
  background: var(--color-bg-hover);
}

.log-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-auto-rows: max-content;
  gap: var(--space-4);
  padding: var(--space-2) var(--space-6) var(--space-6);
  overflow-y: auto;
}

.live-dot,
.ball {
  display: inline-block;
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-brand-live);
}

.ball {
  background: var(--color-ball);
}

/* The scoreboard is the title: names and score only appear here. */
.board {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--font-size-lg);
}

.board th {
  width: 100%;
  max-width: 0;
  padding: 2px 0;
  text-align: left;
  font-weight: var(--font-weight-bold);
  color: var(--color-text-primary);
}

.who {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.who-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mark {
  flex: none;
  width: 4px;
  height: 22px;
  border-radius: 2px;
  background: var(--log-1);
}

.mark-2 {
  background: var(--log-2);
}

.board td {
  min-width: 34px;
  padding: 2px var(--space-2);
  text-align: center;
  color: var(--color-text-secondary);
}

.board .won {
  font-weight: var(--font-weight-bold);
  color: var(--color-text-primary);
}

.board .now {
  font-weight: var(--font-weight-bold);
  color: var(--color-score);
}

.board .points {
  padding-right: 0;
}

.points span {
  display: block;
  min-width: 46px;
  padding: 2px var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--color-bg-tertiary);
  font-weight: var(--font-weight-bold);
  color: var(--color-score);
}

.set-tabs {
  width: 100%;
}

.set-tabs > button {
  flex: 1 0 auto;
  justify-content: center;
  height: 36px;
  padding: 0 var(--space-3);
}

.panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
}

.chosen {
  min-height: 128px;
  padding: var(--space-3) var(--space-4) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.chosen h3 {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  min-height: 32px;
  margin: 0 0 var(--space-2);
  overflow-wrap: anywhere;
  font-size: var(--font-size-base);
}

.chosen-score {
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-secondary);
}

.to-live {
  margin-left: auto;
}

.waiting {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.stats {
  display: grid;
  gap: var(--space-3);
  margin: 0;
}

.stat {
  display: grid;
  grid-template-columns: 4rem minmax(0, 1fr) 4rem;
  row-gap: var(--space-1);
  align-items: baseline;
}

.stat dt {
  grid-area: 1 / 2;
  text-align: center;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.stat dd {
  grid-area: 1 / 1;
  margin: 0;
  font-weight: var(--font-weight-bold);
}

.stat .stat-2 {
  grid-area: 1 / 3;
  text-align: right;
}

.meter {
  grid-area: 2 / 1 / 3 / 4;
  display: flex;
  gap: 2px;
  height: 4px;
}

.meter i {
  flex: 0 1 0;
  border-radius: 2px;
  background: var(--log-1);
}

.meter i + i {
  background: var(--log-2);
}

.status {
  display: grid;
  justify-items: center;
  gap: var(--space-3);
  margin: 0;
  padding: var(--space-6) 0;
  text-align: center;
  color: var(--color-text-muted);
}

.error {
  color: var(--color-error);
}

/* On phones it comes up from the bottom, within reach of the thumb. */
@media (max-width: 560px) {
  .log-overlay {
    align-items: flex-end;
    padding: 0;
  }

  .log {
    max-height: 92dvh;
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  }

  .log-header {
    padding-left: var(--space-4);
  }

  .log-body {
    padding: var(--space-1) var(--space-4) var(--space-6);
  }

  .chosen {
    padding-inline: var(--space-3);
  }

  /* Four or five sets fit without their score, which is right above. */
  .set-tabs:has(:nth-child(4)) span {
    display: none;
  }

  .set-tabs:has(:nth-child(4)) > button {
    padding: 0;
  }
}
</style>
