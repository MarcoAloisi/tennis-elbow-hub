<script setup lang="ts">
import { computed } from 'vue'
import { POINT_TAGS, type PointStep } from '@/utils/gameLog'

/** The points of one game, each in the row of who won it. */
const props = defineProps<{ steps: PointStep[]; names: [string, string]; isBreak: boolean }>()

const cells = computed(() =>
  props.steps.map((step) => ({
    ...step,
    text: step.score ? (step.winner ? step.score[step.winner - 1] : '…') : step.winner ? (props.isBreak ? 'Break' : 'Game') : '…',
    tag: (['MP', 'SP', 'BP'] as const).find((t) => step.tags.includes(t)) ?? null,
    spoken: `${step.winner ? props.names[step.winner - 1] : 'Points missed'}${step.score ? `, ${step.score[0]}-${step.score[1]}` : ', game'}${step.tags.map((t) => `, ${POINT_TAGS[t]}`).join('')}`,
  })),
)
</script>

<template>
  <ol class="rail">
    <li v-for="(cell, i) in cells" :key="i" class="step" :class="`by-${cell.winner ?? 0}`" :title="cell.spoken">
      <span class="sr-only">{{ cell.spoken }}</span>
      <span class="pt" aria-hidden="true">{{ cell.text }}</span>
      <span v-if="cell.tag" class="tag" aria-hidden="true">{{ cell.tag }}</span>
    </li>
  </ol>
</template>

<style scoped>
.rail {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4) 2px;
  list-style: none;
  margin: 0;
  padding: 0;
}

/* Two rows per point: player 1 above, player 2 below, a line between them. */
.step {
  position: relative;
  display: grid;
  grid-template-rows: 26px 26px;
  gap: var(--space-1);
  min-width: 30px;
}

.step::before {
  content: '';
  position: absolute;
  inset: 50% -2px auto 0;
  height: 1px;
  background: var(--color-border-hover);
}

.pt {
  display: grid;
  place-items: center;
  min-width: 0;
  height: 26px;
  padding: 0 var(--space-2);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  font-variant-numeric: tabular-nums;
}

.by-1 .pt {
  background: var(--log-1);
  color: var(--color-text-inverse);
}

.by-2 .pt {
  grid-row: 2;
  background: var(--log-2);
  color: var(--color-text-inverse);
}

.by-0 .pt {
  grid-row: 1 / 3;
  align-self: center;
  background: var(--color-bg-tertiary);
  color: var(--color-text-secondary);
}

.tag {
  position: absolute;
  left: 0;
  right: 0;
  display: grid;
  place-items: center;
  height: 26px;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  color: var(--color-break-point);
}

/* The label goes in the empty half of the column. */
.by-1 .tag {
  bottom: 0;
}

.by-2 .tag {
  top: 0;
}
</style>
