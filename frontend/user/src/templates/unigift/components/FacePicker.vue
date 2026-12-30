<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLocalized } from '../../../composables/useProduct'
import { appleFace, offerState, type Product } from '../catalog'

const props = defineProps<{ products: Product[]; selected: string; emphasizeAvailability?: boolean }>()
const emit = defineEmits<{ select: [product: Product] }>()
const { t } = useI18n()
const { siteCurrency } = useLocalized()
const stateLabel = { pending: 'unigift.soon', out: 'unigift.later', ready: 'unigift.available' }
const states = computed(() => props.products.map(item => offerState(item, siteCurrency.value)))
const mixed = computed(() => states.value.includes('ready') && states.value.some(state => state !== 'ready'))
const group = ref<HTMLElement>()

// Animate the selection only across one row. The control itself never moves,
// so hit targets and keyboard focus remain at their final positions.
watch(() => props.selected, (_, old) => {
  const host = group.value
  if (!host || !window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return
  const buttons = host.querySelectorAll('button')
  const from = buttons[props.products.findIndex(p => p.slug === old)]
  const to = host.querySelector<HTMLElement>('button[aria-pressed=true]')
  if (!from || !to || !to.animate || from.offsetTop !== to.offsetTop) return
  const delta = from.offsetLeft - to.offsetLeft
  if (!delta) return
  const chip = to.querySelector<HTMLElement>('.ug-face-chip')
  chip?.animate([
    { transform: 'translateX(' + delta + 'px) scaleX(' + from.offsetWidth / to.offsetWidth + ')', opacity: .75 },
    { transform: 'translateX(0) scaleX(1)', opacity: 1 },
  ], { duration: 175, easing: 'cubic-bezier(.2,.8,.25,1)' })
}, { flush: 'post' })

function focusChoice(event: KeyboardEvent, index: number) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
  const count = props.products.length
  if (count < 2) return
  const target = {
    ArrowLeft: (index + count - 1) % count,
    ArrowRight: (index + 1) % count,
    Home: 0,
    End: count - 1,
  }[event.key]
  if (target === undefined) return
  event.preventDefault()
  const group = (event.currentTarget as HTMLElement).parentElement
  group?.querySelectorAll('button')[target]?.focus()
}
</script>

<template>
  <div ref="group" role="group" :aria-label="t('unigift.detail.faceLabel')" class="ug-faces" :class="{ 'ug-faces--grid': products.length > 5 }">
    <button v-for="(item, i) in products" :key="item.slug" type="button" :aria-pressed="item.slug === selected"
      :class="{ 'ug-faces__unavailable': (props.emphasizeAvailability || mixed) && states[i] !== 'ready' }"
      :title="t(stateLabel[states[i]!])"
      :aria-label="t('unigift.detail.faceValue', { amount: appleFace(item) }) + ' · ' + t(stateLabel[states[i]!])"
      @keydown="focusChoice($event, i)" @click="emit('select', item)">
      <i v-if="item.slug === selected" class="ug-face-chip" aria-hidden="true" />
      <span v-if="mixed && states[i] === 'ready'" class="ug-face-ready" aria-hidden="true" />
      ${{ appleFace(item) }}
    </button>
  </div>
</template>

<style scoped>
.ug-faces { display: flex; flex-wrap: wrap; gap: clamp(6px, .8vw, 10px); font-variant-numeric: tabular-nums; }
.ug-faces--grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.ug-face-chip { position: absolute; left: 0; right: 0; bottom: 5px; height: 3px; z-index: -1; transform-origin: left center; pointer-events: none; }
.ug-face-chip::before { content: ''; display: block; width: 16px; height: 100%; margin: auto; border-radius: 4px; background: #b79aff; }
.ug-face-ready { position: absolute; width: 6px; height: 6px; top: 5px; right: 5px; border-radius: 50%; background: var(--ui-success); }
button[aria-pressed=true] .ug-face-ready { background: #76e6af; }
.ug-faces button {
  position: relative;
  isolation: isolate;
  flex: 1 0 auto;
  min-width: 46px;
  padding: 0 clamp(7px, 1.2vw, 15px);
  min-height: clamp(46px, 4.1vw, 55px);
  border-radius: 14px;
  border: 1px solid #d7d7df;
  background: #fff;
  color: var(--ug-text);
  font-size: clamp(15px, 1.28vw, 17px);
  font-weight: 580;
  letter-spacing: -.02em;
  transition: border-color .15s, background .15s, transform .15s;
}
.ug-faces button.ug-faces__unavailable:not([aria-pressed=true]) { color: #676770; border-style: dashed; background: #f6f6f8; }
.ug-faces button[aria-pressed=true] { color: #fff; border-color: var(--ug-text); background: var(--ug-text); z-index: 1; }
@media (hover:hover) { .ug-faces button:hover { border-color: var(--ug-text); } }
.ug-faces button:active { transform: scale(.97); }
@media (prefers-reduced-motion: reduce) {
  .ug-faces button { transition: none; }
  .ug-faces button:active { transform: none; }
}
@media (max-width: 374px) { .ug-faces button { min-width: 42px; padding: 0 5px; font-size: 14px; } }
</style>
