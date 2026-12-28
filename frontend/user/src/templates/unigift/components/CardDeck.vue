<script setup lang="ts">
import { computed, ref } from 'vue'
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
let start: { x: number; y: number; id: number } | null = null
function step(delta: -1 | 1) {
  const product = delta === 1 ? next.value : previous.value
  if (!product) return
  direction.value = delta
  emit('select', product)
}
function begin(e: PointerEvent) {
  if (!e.isPrimary || e.button !== 0) { start = null; return }
  start = { x: e.clientX, y: e.clientY, id: e.pointerId }
  const surface = e.currentTarget as HTMLElement
  surface.setPointerCapture(e.pointerId)
}
function end(e: PointerEvent) {
  if (!start || e.pointerId !== start.id) return
  const delta = swipeDirection(e.clientX - start.x, e.clientY - start.y)
  start = null
  if (delta) step(delta)
}
</script>

<template>
  <div class="ug-deck" :class="{ 'ug-deck--back': direction < 0 }" :data-value="appleFace(current)"
    @keydown.left.prevent="step(-1)" @keydown.right.prevent="step(1)">
    <div class="ug-deck__fan" :class="{ 'ug-deck__fan--active': !!next }"
      @pointerdown="begin" @pointerup="end" @pointercancel="start = null" @dragstart.prevent>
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
.ug-deck[data-value="100"] { --tone: #ffe9ec; }
.ug-deck[data-value="200"] { --tone: #dfedf9; }
.ug-deck[data-value="500"] { --tone: #ddf4ed; }
.ug-deck[data-value="1000"] { --tone: #ffebd9; }
.ug-deck__fan { display: grid; place-items: center; position: relative; aspect-ratio: 1.56; container-type: inline-size; user-select: none; -webkit-user-select: none; }
.ug-deck__fan--active { touch-action: pan-y pinch-zoom; cursor: grab; }
.ug-deck__fan--active:active { cursor: grabbing; }
.ug-deck__fan::before { content: ''; position: absolute; inset: 0 -3%; background: radial-gradient(ellipse closest-side, var(--tone), transparent); transform: scale(1.2); z-index: -1; }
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
@media (prefers-reduced-motion: no-preference) {
  .ug-deck__fan > .ug-art--stack :deep(.ug-sheet) { animation: ug-choose .32s cubic-bezier(.24,.8,.25,1); }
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
