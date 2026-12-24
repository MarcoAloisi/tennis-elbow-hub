<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Pause, Play } from 'lucide-vue-next'
import type { GameServer } from '@/stores/scores'
import type { CourtScene } from './scene'
import { courtState, EMPTY_COURT, lastPoint, PRESSURE_LABEL, sideNames, type Side } from './state'

const props = defineProps<{
  match: GameServer | null
  /** While true, no match means it is not known yet. Afterwards it means an empty court. */
  loading?: boolean
  /** From 0 to 1 the court builds itself up. Leave it out to show it built. */
  progress?: number
  message?: string
  paused?: boolean
  /** A finished match, point by point: it can be paused even without the 3D court. */
  replay?: boolean
}>()
const emit = defineEmits<{ 'toggle-pause': [] }>()

const STILLS = import.meta.glob<string>('./assets/stills/*.webp', { eager: true, query: '?url', import: 'default' })

const canvas = ref<HTMLCanvasElement | null>(null)
const mode = ref<'3d' | 'still'>('3d')
const ready = ref(false)
const built = ref(props.progress === undefined)
const hasPlayers = ref(false)

const state = computed(() => (props.match ? courtState(props.match) : null))
const names = computed(() => (props.match ? sideNames(props.match) : ['', '']))
const still = computed(() => STILLS[`./assets/stills/${state.value?.surface ?? 'hard'}.webp`])

function note(side: Side) {
  const pressure = state.value?.pressure
  if (pressure?.side === side) return PRESSURE_LABEL[pressure.type]
  return state.value?.server === side ? 'Serving' : ''
}

let scene: CourtScene | null = null
let unmounted = false

function canRender3d() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}

onMounted(async () => {
  if (!canRender3d()) {
    mode.value = 'still'
    return
  }
  // The scoreboard comes first: three.js waits until the browser has nothing more urgent to do.
  await new Promise<void>((done) => {
    if ('requestIdleCallback' in window) requestIdleCallback(() => done(), { timeout: 1500 })
    else setTimeout(done, 300)
  })
  try {
    const { createScene } = await import('./scene')
    await document.fonts?.load('700 240px Inter', '0123456789AD').catch(() => {})
    if (unmounted || !canvas.value) return
    const created = await createScene(canvas.value, {
      light: matchMedia('(max-width: 768px)').matches,
      assembly: props.progress !== undefined,
      onPlayers: props.progress === undefined ? () => { hasPlayers.value = true } : undefined,
      onFail: () => { mode.value = 'still' },
    })
    if (unmounted) return created.destroy()
    scene = created
    if (import.meta.env.VITE_COURT_DEBUG) (window as any).__court = scene
    if (props.paused) scene.pause(true)
    update()
  } catch (e) {
    console.error('Live court:', e)
    mode.value = 'still'
  }
})
onUnmounted(() => {
  unmounted = true
  scene?.destroy()
  scene = null
})

let shownMatch: GameServer | null = null
function update() {
  if (!scene) return
  if (props.progress !== undefined) built.value = scene.assemble(props.progress)
  const shown = state.value ?? (props.loading ? null : EMPTY_COURT)
  if (built.value && shown) {
    const point = shownMatch && props.match ? lastPoint(shownMatch, props.match) : null
    shownMatch = props.match
    scene.show(shown, point, /Doubles/.test(props.match?.game_info?.mode_display ?? ''))
  }
  if (shown || props.progress !== undefined) ready.value = true
}
watch([state, () => props.loading, () => props.progress], update)
watch(() => props.paused, (paused) => scene?.pause(!!paused))

watch(() => props.match, (match, before) => {
  const now = match?.live_state
  const old = before?.live_state
  if (!scene || !built.value || !now || !old || match!.match_id !== before!.match_id) return
  const winner = (a: [number, number], b: [number, number]) => (b[0] > a[0] ? 1 : b[1] > a[1] ? 2 : null)
  const set = winner(old.sets_won, now.sets_won)
  const game = winner(old.current_set_games, now.current_set_games)
  if (set || game) scene.celebrate((set ?? game)!, !!set)
})

function onPointerMove(e: PointerEvent) {
  if (e.pointerType !== 'mouse') return
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  scene?.lookAt(((e.clientX - box.left) / box.width) * 2 - 1, ((e.clientY - box.top) / box.height) * 2 - 1)
}
</script>

<template>
  <div class="live-court" @pointermove="onPointerMove" @pointerleave="scene?.lookAt(0, 0)">
    <canvas v-if="mode === '3d'" ref="canvas" class="picture" :class="{ ready }" aria-hidden="true"></canvas>
    <img v-else class="picture still" :src="still" alt="" width="1640" height="648" />
    <template v-if="match && (built || mode === 'still')">
      <div
        v-for="side in ([1, 2] as const)"
        :key="side"
        class="end"
        :class="[`end-${side}`, state?.pressure?.side === side && `pressure-${state.pressure.type}`]"
      >
        <span v-if="mode === 'still' && state?.points" class="end-points">{{ state.points[side - 1] }}</span>
        <span class="end-name">{{ names[side - 1] }}</span>
        <span class="end-note">{{ note(side) }}</span>
      </div>
      <button v-if="mode === '3d' && ready ? replay || (hasPlayers && state?.readable) : replay" type="button" class="pause" :aria-label="paused ? 'Play' : 'Pause'" :title="paused ? 'Play' : 'Pause'" @click="emit('toggle-pause')">
        <component :is="paused ? Play : Pause" :size="16" aria-hidden="true" />
      </button>
      <p v-if="message || !state?.readable" class="court-message">{{ message || 'Score not available yet' }}</p>
    </template>
  </div>
</template>

<style scoped>
.live-court {
  position: relative;
  min-width: 0;
  overflow: hidden;
}

.picture {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

canvas.picture {
  opacity: 0;
  transition: opacity 500ms cubic-bezier(0.23, 1, 0.32, 1);
}

canvas.picture.ready {
  opacity: 1;
}

.still {
  object-fit: contain;
  object-position: center top;
}

.end {
  --pressure-color: var(--color-break-point);
  position: absolute;
  bottom: var(--space-3);
  max-width: 46%;
  display: flex;
  flex-direction: column;
  gap: 2px;
  line-height: var(--line-height-tight);
  pointer-events: none;
}

.end-1 {
  left: var(--space-4);
}

.end-2 {
  right: var(--space-4);
  text-align: right;
}

.end-points {
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-bold);
  font-variant-numeric: tabular-nums;
}

.end-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
  color: var(--color-text-primary);
}

.end-note {
  min-height: 1.25em;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-secondary);
}

[class*='pressure-'] .end-note,
[class*='pressure-'] .end-points {
  color: var(--pressure-color);
}

.pause {
  position: absolute;
  top: var(--space-2);
  right: var(--space-2);
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: var(--radius-md);
  color: var(--color-text-secondary);
  background: transparent;
  cursor: pointer;
}

.pause:hover {
  color: var(--color-text-primary);
  background: var(--color-bg-hover);
}

.court-message {
  position: absolute;
  inset: auto 0 var(--space-3);
  text-align: center;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

@media (max-width: 768px) {
  .end {
    bottom: var(--space-2);
  }

  .end-name {
    font-size: var(--font-size-base);
  }

  /* One line under the court: the ball already shows who serves. */
  canvas ~ .end {
    max-width: 38%;
    flex-direction: row;
    align-items: baseline;
    gap: var(--space-2);
  }

  canvas ~ .end-2 {
    flex-direction: row-reverse;
  }

  canvas ~ .end[class*='pressure-'] {
    max-width: 60%;
  }

  canvas ~ .end .end-note {
    flex: none;
  }

  canvas ~ .end:not([class*='pressure-']) .end-note,
  .live-court:has(.court-message) canvas ~ .end {
    display: none;
  }
}
</style>
