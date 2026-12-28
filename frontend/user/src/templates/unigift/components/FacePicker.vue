<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLocalized } from '../../../composables/useProduct'
import { appleFace, offerState, type Product } from '../catalog'

const props = defineProps<{ products: Product[]; selected: string }>()
const emit = defineEmits<{ select: [product: Product] }>()
const { t } = useI18n()
const { siteCurrency } = useLocalized()
const stateLabel = { pending: 'unigift.soon', out: 'unigift.later', ready: 'unigift.available' }
const states = computed(() => props.products.map(item => offerState(item, siteCurrency.value)))
const mixed = computed(() => states.value.includes('ready') && states.value.some(state => state !== 'ready'))

function focusChoice(event: KeyboardEvent, index: number) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
  const count = props.products.length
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
  <div role="group" :aria-label="t('unigift.detail.faceLabel')" class="ug-faces">
    <button v-for="(item, i) in products" :key="item.slug" type="button" :aria-pressed="item.slug === selected"
      :class="{ 'ug-faces__unavailable': mixed && states[i] !== 'ready' }"
      :title="t(stateLabel[states[i]!])"
      :aria-label="t('unigift.detail.faceValue', { amount: appleFace(item) }) + ' · ' + t(stateLabel[states[i]!])"
      @keydown="focusChoice($event, i)" @click="emit('select', item)">
      ${{ appleFace(item) }}
    </button>
  </div>
</template>

<style scoped>
.ug-faces { display: flex; flex-wrap: wrap; gap: clamp(6px, .8vw, 10px); }
.ug-faces button {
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
.ug-faces button[aria-pressed=true] { color: #fff; border-color: var(--ug-text); background: var(--ug-text); }
@media (hover:hover) { .ug-faces button:hover { border-color: var(--ug-text); } }
.ug-faces button:active { transform: scale(.97); }
@media (max-width: 374px) { .ug-faces button { min-width: 42px; padding: 0 5px; font-size: 14px; } }
</style>
