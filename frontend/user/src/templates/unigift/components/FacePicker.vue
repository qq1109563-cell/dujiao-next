<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useLocalized } from '../../../composables/useProduct'
import { appleFace, offerState, type Product } from '../catalog'

defineProps<{ products: Product[]; selected: string }>()
defineEmits<{ select: [product: Product] }>()
const { t } = useI18n()
const { siteCurrency } = useLocalized()
const stateLabel = { pending: 'unigift.soon', out: 'unigift.later', ready: 'unigift.available' }
</script>

<template>
  <div role="group" :aria-label="t('unigift.detail.faceLabel')" class="ug-faces">
    <button v-for="item in products" :key="item.slug" type="button" :aria-pressed="item.slug === selected"
      :aria-label="t('unigift.detail.faceValue', { amount: appleFace(item) }) + ' · ' + t(stateLabel[offerState(item, siteCurrency)])"
      @click="$emit('select', item)">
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
.ug-faces button[aria-pressed=true] { border-color: var(--ug-text); box-shadow: inset 0 0 0 1px var(--ug-text); background: #fbfbfc; }
@media (hover:hover) { .ug-faces button:hover { border-color: var(--ug-text); } }
.ug-faces button:active { transform: scale(.97); }
@media (max-width: 374px) { .ug-faces button { min-width: 42px; padding: 0 5px; font-size: 14px; } }
</style>
