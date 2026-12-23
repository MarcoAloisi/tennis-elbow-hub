<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

// <details> opens before any script has run, and it reports its own expanded state.
const root = ref<HTMLDetailsElement | null>(null)
const route = useRoute()

function close() {
  if (!root.value?.open) return
  if (root.value.contains(document.activeElement)) root.value.querySelector('summary')!.focus({ preventScroll: true })
  root.value.open = false
}
function onPointerDown(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node)) close()
}
function onFocusOut(event: FocusEvent) {
  if (event.relatedTarget && !root.value?.contains(event.relatedTarget as Node)) root.value!.open = false
}

watch(() => route.fullPath, close)
onMounted(() => document.addEventListener('pointerdown', onPointerDown))
onUnmounted(() => document.removeEventListener('pointerdown', onPointerDown))
</script>

<template>
  <details ref="root" class="nav-menu" @keydown.esc="close" @focusout="onFocusOut">
    <summary class="nav-item"><slot name="summary" /></summary>
    <div class="nav-panel" @click="nextTick(close)"><slot /></div>
  </details>
</template>
