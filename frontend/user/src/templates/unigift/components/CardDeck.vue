<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { appleFace, type Product } from '../catalog'
import { adjacentFace, swipeDirection } from '../storefront'
import GiftArt from './GiftArt.vue'

const props = defineProps<{ items: Product[]; current: Product }>()
const emit = defineEmits<{ select: [product: Product] }>()
const { t } = useI18n()
const previous = computed(() => adjacentFace(props.items, props.current.slug, -1))
const next = computed(() => adjacentFace(props.items, props.current.slug, 1))
const sides = computed(() => [previous.value, next.value])
const direction = ref(1)
const fan = ref<HTMLElement>()
let start: { x: number; y: number; id: number } | null = null
function resetGesture() {
  const pointerId = start?.id
  start = null
  if (pointerId !== undefined && fan.value?.hasPointerCapture?.(pointerId)) {
    try { fan.value.releasePointerCapture(pointerId) } catch { /* capture may already be gone */ }
  }
  fan.value?.style.removeProperty('--drag-x')
  fan.value?.style.removeProperty('--drag-angle')
  fan.value?.classList.remove('ug-deck__fan--moving')
}
watch(() => props.current.slug, resetGesture)
function step(delta: -1 | 1) {
  const product = delta === 1 ? next.value : previous.value
  if (!product) return
  direction.value = delta
  emit('select', product)
}
function begin(e: PointerEvent) {
  if (!e.isPrimary || e.button !== 0 || !next.value) return resetGesture()
  start = { x: e.clientX, y: e.clientY, id: e.pointerId }
  const surface = e.currentTarget as HTMLElement
  if (!surface.hasPointerCapture?.(e.pointerId)) {
    try { surface.setPointerCapture(e.pointerId) } catch { resetGesture() }
  }
}
function move(e: PointerEvent) {
  if (!start || e.pointerId !== start.id || !fan.value) return
  const x = e.clientX - start.x
  const y = e.clientY - start.y
  if (Math.abs(y) > 12 && Math.abs(x) < Math.abs(y)) return resetGesture()
  if (Math.abs(x) < 5 && !fan.value.classList.contains('ug-deck__fan--moving')) return
  // A bounded hint while dragging. Keep the displayed face and price unchanged until release.
  const offset = 36 * Math.tanh(x / 80)
  fan.value.style.setProperty('--drag-x', offset + 'px')
  fan.value.style.setProperty('--drag-angle', offset / 12 + 'deg')
  fan.value.classList.add('ug-deck__fan--moving')
}
function end(e: PointerEvent) {
  if (!start || e.pointerId !== start.id) return
  const delta = swipeDirection(e.clientX - start.x, e.clientY - start.y)
  resetGesture()
  if (delta) step(delta)
}
function keyStep(event: KeyboardEvent, delta: -1 | 1) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
  const product = delta === 1 ? next.value : previous.value
  if (!product) return
  event.preventDefault()
  step(delta)
}
</script>

<template>
  <div class="ug-deck" role="group" tabindex="0" :aria-label="t('unigift.face')" :class="{ 'ug-deck--back': direction < 0 }" :data-value="appleFace(current)"
    @keydown.left="keyStep($event, -1)" @keydown.right="keyStep($event, 1)">
    <div ref="fan" class="ug-deck__fan" :class="{ 'ug-deck__fan--active': !!next }"
      @pointerdown="begin" @pointermove="move" @pointerup="end" @pointercancel="resetGesture" @lostpointercapture="resetGesture" @dragstart.prevent>
      <GiftArt :product="current" stacked />
      <template v-for="(item, index) in sides" :key="index">
        <GiftArt v-if="item && (index === 1 || items.length > 2)" :product="item" compact
          class="ug-deck__side" :class="index ? 'ug-deck__side--right' : 'ug-deck__side--left'" />
      </template>
    </div>
    <template v-if="previous && next">
      <button type="button" class="ug-deck__step" :aria-label="t('unigift.store.previous', { amount: appleFace(previous) })" @click="step(-1)"><ChevronLeft :size="19" /></button>
      <button type="button" class="ug-deck__step ug-deck__step--next" :aria-label="t('unigift.store.next', { amount: appleFace(next) })" @click="step(1)"><ChevronRight :size="19" /></button>
    </template>
  </div>
</template>

<style scoped>
.ug-deck { width: 100%; min-width: 0; position: relative; isolation: isolate; --tone: #efeafa; }
.ug-deck[data-value="5"] { --tone: #e2f5ec; }
.ug-deck[data-value="10"] { --tone: #ffeedb; }
.ug-deck[data-value="20"] { --tone: #e5ecfc; }
.ug-deck[data-value="100"] { --tone: #ffe9ec; }
.ug-deck[data-value="200"] { --tone: #dfedf9; }
.ug-deck[data-value="500"] { --tone: #ddf4ed; }
.ug-deck[data-value="1000"] { --tone: #ffebd9; }
.ug-deck__fan { display: grid; place-items: center; position: relative; aspect-ratio: 1.56; container-type: inline-size; user-select: none; -webkit-user-select: none; }
.ug-deck__fan--active { touch-action: pan-y pinch-zoom; cursor: grab; }
.ug-deck__fan--active:active { cursor: grabbing; }
.ug-deck__fan::before { content: ''; position: absolute; inset: 0 -3%; background: radial-gradient(ellipse closest-side, var(--tone), transparent); transform: scale(1.24); z-index: -1; pointer-events: none; }
.ug-deck__fan > .ug-art { grid-area: 1/1; aspect-ratio: 1.585; width: 62%; pointer-events: none; background: transparent; }
.ug-deck__fan > .ug-art--stack { z-index: 2; transform: translateY(9%); }
.ug-deck__fan .ug-deck__side { width: 55%; }
.ug-deck__side--left { transform: translate(-30%, -17%) rotate(-17deg); }
.ug-deck__side--right { transform: translate(30%, -17%) rotate(17deg); }
.ug-deck__side--left :deep(img:not(.ug-art__custom)) { transform: translate(-82%, -12%) scale(.54); }
.ug-deck__side--right :deep(img:not(.ug-art__custom)) { transform: translate(82%, -12%) scale(.54); }
.ug-deck__side :deep(.ug-sheet) { width: 100%; background: linear-gradient(150deg, var(--art-tone), #fff 135%); box-shadow: inset 0 0 0 1px #fff, 0 0 0 1px #3425490d, 0 4cqw 8cqw -3cqw #31214a2b; }
.ug-deck__step { position: absolute; top: 54%; transform: translateY(-50%); left: 0; width: 46px; height: 46px; display: grid; place-items: center; border-radius: 50%; color: #34333a; }
.ug-deck__step svg { position: relative; }
.ug-deck__step::before { content: ''; position: absolute; inset: 4px; background: #ffffffeb; box-shadow: 0 2px 8px #27213f12,0 0 0 1px #21132c09; border-radius: inherit; transition: scale .17s; }
.ug-deck__step--next { left: auto; right: 0; }
.ug-deck__step:active::before { scale: .91; }
@media (hover:hover) { .ug-deck__step:hover::before { scale: 1.1; } }
@media (prefers-reduced-motion: reduce) {
  .ug-deck__step::before { transition: none; }
  .ug-deck__step:hover::before, .ug-deck__step:active::before { scale: 1; }
}
@media (prefers-reduced-motion: no-preference) {
  .ug-deck__fan > .ug-art--stack { transition: transform .32s cubic-bezier(.22,1.32,.36,1); }
  .ug-deck__fan--moving > .ug-art--stack { transform: translate(var(--drag-x), 9%) rotate(var(--drag-angle)); transition: none; }
  .ug-deck__fan > .ug-art--stack :deep(.ug-sheet) { animation: ug-choose .3s cubic-bezier(.24,.8,.25,1); }
  .ug-deck__side { transition: translate .26s cubic-bezier(.22,1.32,.36,1); }
  .ug-deck__fan--moving > .ug-deck__side { translate: calc(-.12 * var(--drag-x)) 0; transition: none; }
  .ug-deck--back { --entry: -1; }
  @keyframes ug-choose { from { opacity: .72; translate: calc(var(--entry, 1) * 4%) 2%; } }
}
@media (max-width:760px) {
  .ug-deck__step { width: 44px; height: 44px; left: -6px; }
  .ug-deck__step--next { left: auto; right: -6px; }
  .ug-deck__step::before { inset: 6px; }
  .ug-deck__fan > .ug-art--stack { width: 66%; }
}
</style>
