<script setup lang="ts">
import { gameResult, type LogGame } from '@/utils/gameLog'

/** One column per game of the set, towards who won it. The longer the game, the taller the column. */
const props = defineProps<{ games: LogGame[]; names: [string, string]; selected: string | null }>()
const emit = defineEmits<{ select: [key: string] }>()

const height = (game: LogGame) => Math.min(100, 40 + Math.max(0, game.steps.length - 4) * 5)
const spoken = (game: LogGame) => `Set ${game.set}, ${game.score[0]}-${game.score[1]}: ${gameResult(game, props.names)}`
</script>

<template>
  <div class="games-chart">
    <span class="name name-1">{{ names[0] }}</span>
    <fieldset class="columns" :style="{ '--n': Math.max(7, games.length) }">
      <legend class="sr-only">Games of the set</legend>
      <label v-for="g in games" :key="g.key" class="column" :class="{ on: g.key === selected, broke: g.broke }" :title="spoken(g)">
        <!-- Roving tabindex: one stop for the whole chart, arrows inside. -->
        <input type="radio" name="log-game" class="sr-only" :value="g.key" :checked="g.key === selected" :tabindex="g.key === selected ? 0 : -1" :aria-label="spoken(g)" @change="emit('select', g.key)" />
        <span class="half" aria-hidden="true">
          <i class="ball" :class="{ off: g.server !== 1 }"></i>
          <span class="room"><i v-if="g.winner === 1" class="bar" :style="{ height: `${height(g)}%` }"></i></span>
        </span>
        <span class="score" aria-hidden="true"><i v-if="!g.winner" class="live-dot"></i><template v-else>{{ g.score[0] }}-{{ g.score[1] }}</template></span>
        <span class="half bottom" aria-hidden="true">
          <i class="ball" :class="{ off: g.server !== 2 }"></i>
          <span class="room"><i v-if="g.winner === 2" class="bar" :style="{ height: `${height(g)}%` }"></i></span>
        </span>
      </label>
    </fieldset>
    <span class="name name-2">{{ names[1] }}</span>
    <p class="key"><span><i class="ball"></i>Serving</span><span><i class="swatch"></i>Break</span><span>Taller: more points</span></p>
  </div>
</template>

<style scoped>
.name {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  overflow: hidden;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  white-space: nowrap;
}

.name::before {
  content: '';
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 2px;
  background: var(--log-1);
}

.name-2::before {
  background: var(--log-2);
}

.columns {
  display: grid;
  grid-template-columns: repeat(var(--n), minmax(24px, 1fr));
  gap: 2px;
  min-width: 0;
  margin: var(--space-1) 0;
  padding: 0;
  border: 0;
}

.column {
  display: grid;
  grid-template-rows: 72px auto 72px;
  border-radius: var(--radius-md);
  cursor: pointer;
}

.column:hover {
  background: var(--color-bg-hover);
}

.column.on {
  background: var(--color-bg-tertiary);
}

.column:has(:focus-visible) {
  outline: 2px solid var(--color-accent);
  outline-offset: 1px;
}

.half {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-1);
  min-height: 0;
  padding: var(--space-2) 0 2px;
}

.bottom {
  flex-direction: column-reverse;
  padding: 2px 0 var(--space-2);
}

.room {
  display: flex;
  flex: 1;
  align-items: flex-end;
  justify-content: center;
  width: 100%;
  min-height: 0;
}

.bottom .room {
  align-items: flex-start;
}

.bar {
  width: min(22px, 74%);
  border-radius: var(--radius-sm) var(--radius-sm) 0 0;
  background: var(--log-1);
}

.bottom .bar {
  border-radius: 0 0 var(--radius-sm) var(--radius-sm);
  background: var(--log-2);
}

.broke .bar {
  box-shadow: 0 0 0 2px var(--color-break-point);
}

.score {
  text-align: center;
  white-space: nowrap;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  line-height: var(--line-height-normal);
  color: var(--color-text-secondary);
}

.on .score {
  color: var(--color-text-primary);
}

.ball,
.live-dot {
  display: inline-block;
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--color-ball);
}

.live-dot {
  background: var(--color-brand-live);
}

.off {
  visibility: hidden;
}

.key {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-4);
  margin: var(--space-2) 0 0;
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
}

.key span {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.swatch {
  width: 10px;
  height: 10px;
  border-radius: 2px;
  box-shadow: inset 0 0 0 2px var(--color-break-point);
}

@media (max-width: 560px) {
  .column {
    grid-template-rows: 60px auto 60px;
  }
}
</style>
