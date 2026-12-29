<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, Clock3, PackageCheck } from 'lucide-vue-next'
import { orderProgress } from '../orders'

const props = defineProps<{ order: Parameters<typeof orderProgress>[0] }>()
const { t } = useI18n()
const stage = computed(() => orderProgress(props.order))
const current = computed(() => {
  switch (stage.value) {
    case 'pending':
    case 'paid': return 1
    case 'processing': return 2
    case 'partial':
    case 'delivered': return 3
    default: return -1
  }
})
const labels = computed(() => [
  t('unigift.ordersV3.placed'),
  t(stage.value === 'pending' ? 'unigift.ordersV3.payment' : 'unigift.ordersV3.paid'),
  t('unigift.ordersV3.processing'),
  t(stage.value === 'delivered' ? 'unigift.ordersV3.delivered'
    : stage.value === 'partial' ? 'unigift.ordersV3.partial' : 'unigift.ordersV3.delivering'),
])
</script>

<template>
  <ol v-if="stage" class="uo-progress" :class="{ 'uo-progress--complete': stage === 'delivered' }"
    :aria-label="t('unigift.ordersV3.stepTitle')">
    <li v-for="(label, index) in labels" :key="index" :aria-current="index === current ? 'step' : undefined"
      :class="{ 'uo-progress__passed': index < current }">
      <span aria-hidden="true">
        <Check v-if="index < current" :size="13" :stroke-width="2.8" />
        <PackageCheck v-else-if="stage === 'delivered'" :size="16" />
        <Check v-else-if="index === current && stage === 'paid'" :size="15" />
        <Clock3 v-else-if="index === current" :size="14" />
      </span>
      {{ label }}
    </li>
  </ol>
</template>

<style scoped>
.uo-progress {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); width: 100%; padding-top: 5px;
  --uo-progress-accent: var(--ug-accent); --uo-progress-size: 25px;
}
.uo-progress li {
  position: relative; display: grid; min-width: 0; align-content: start; justify-items: center; gap: 7px;
  padding-inline: 2px; text-align: center; color: var(--ug-muted); font-size: 13px; line-height: 1.35; font-weight: 500;
}
.uo-progress li + li::before {
  position: absolute; content: ''; top: calc(var(--uo-progress-size) / 2); height: 2px;
  background: var(--ug-line); right: calc(50% + 17px); width: calc(100% - 34px); border-radius: 2px;
}
.uo-progress li span {
  display: grid; place-items: center; width: var(--uo-progress-size); height: var(--uo-progress-size);
  background: var(--ug-bg); border-radius: 50%; border: 1px solid var(--ug-line);
}
.uo-progress .uo-progress__passed + li::before, .uo-progress .uo-progress__passed span { background: var(--ui-success); color: white; border-color: transparent; }
.uo-progress [aria-current] { color: var(--uo-progress-accent); font-weight: 620; }
.uo-progress [aria-current] span { border-color: currentColor; background: var(--ug-surface); }
.uo-progress--complete { --uo-progress-accent: var(--ui-success); }
.uo-progress--complete [aria-current] span { color: white; background: var(--ui-success); border-color: transparent; }
@media (prefers-reduced-motion: no-preference) {
  .uo-progress--complete [aria-current] span { animation: receipt-check .32s ease-out both; }
  @keyframes receipt-check { from { transform: scale(.72); opacity: .35; } 68% { transform: scale(1.06); } }
}
@media (max-width: 480px) {
  .uo-progress li { font-size: clamp(10px, 3.1vw, 12px); line-height: 1.3; }
  .uo-progress { --uo-progress-size: 22px; }
  .uo-progress li + li::before { right: calc(50% + 14px); width: calc(100% - 28px); }
}
</style>
