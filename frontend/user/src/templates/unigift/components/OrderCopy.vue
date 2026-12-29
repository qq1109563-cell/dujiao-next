<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, Copy } from 'lucide-vue-next'
import { copyText } from '../../../utils/clipboard'

const props = defineProps<{ text: string; summary?: boolean }>()
const { t } = useI18n()
const pending = ref(false)
const copied = ref(false)
const failed = ref(false)
const manual = ref<HTMLTextAreaElement>()
let attempt = 0
let timer: number | undefined
function reset() {
  attempt++
  window.clearTimeout(timer)
  pending.value = copied.value = failed.value = false
}
watch([() => props.text, () => props.summary], reset)
onBeforeUnmount(reset)
async function copy() {
  if (pending.value || !props.text) return
  reset()
  pending.value = true
  const request = attempt
  try {
    await copyText(props.text)
    if (request !== attempt) return
    copied.value = true
    timer = window.setTimeout(() => { copied.value = false }, 2400)
  } catch {
    if (request !== attempt) return
    failed.value = true
    await nextTick()
    manual.value?.focus()
    manual.value?.select()
  } finally {
    if (request === attempt) pending.value = false
  }
}
</script>

<template>
  <div v-if="text" class="uo-copy" :class="{ 'uo-copy--summary': summary }">
    <button type="button" class="uo-copy-trigger" :aria-busy="pending" :aria-disabled="pending" :disabled="pending" @click="copy">
      <span v-if="!summary">{{ t('orders.orderNo') }} <bdi dir="ltr" translate="no">{{ text }}</bdi></span>
      <component :is="copied ? Check : Copy" :size="16" aria-hidden="true" />
      <span :class="{ 'sr-only': !summary }" role="status" aria-live="polite" aria-atomic="true">{{ summary
        ? t(copied ? 'unigift.ordersV3.summaryCopied' : 'unigift.ordersV3.copySummary')
        : t(copied ? 'unigift.ordersV3.numberCopied' : 'unigift.ordersV3.copyNumber') }}</span>
    </button>
    <template v-if="failed">
      <p class="uo-note" role="alert">{{ t('unigift.ordersV3.manual') }}</p>
      <textarea ref="manual" :rows="summary ? 5 : 2" readonly :value="text" translate="no" dir="auto"
        :aria-label="t(summary ? 'unigift.ordersV3.copySummary' : 'unigift.ordersV3.copyNumber')" @click="manual?.select()" />
    </template>
  </div>
</template>

<style scoped>
.uo-copy { min-width: 0; max-width: 100%; overflow-wrap: anywhere; }
.uo-copy-trigger {
  display: inline-flex; gap: 7px; align-items: center; min-height: 44px; max-width: 100%;
  text-align: start; color: var(--ug-muted); font-size: 14px; line-height: 1.45;
}
.uo-copy-trigger span { min-width: 0; }
.uo-copy-trigger svg { flex: none; color: var(--ug-accent); }
.uo-copy-trigger bdi { color: var(--ug-text); user-select: text; }
.uo-copy--summary .uo-copy-trigger { font-weight: 550; color: var(--ug-accent); }
.uo-copy textarea { width: 100%; border: 1px solid var(--ug-line); border-radius: 12px; font-size: 16px; padding: 9px; margin-top: 6px; }
@media (hover: hover) { .uo-copy-trigger:hover { text-decoration: underline; text-underline-offset: 3px; } }
</style>
