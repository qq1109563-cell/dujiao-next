<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, Copy, Download, Eye, EyeOff, LockKeyhole } from 'lucide-vue-next'
import { copyText } from '../../../utils/clipboard'
import { deliveryCards, deliveryContent } from '../orders'

const props = defineProps<{
  fulfillment: Parameters<typeof deliveryCards>[0]
  items?: Parameters<typeof deliveryCards>[1]
  lines: string[]
  truncated: boolean
  downloading: boolean
}>()
defineEmits<{ download: [] }>()
const { t } = useI18n()
const value = computed(() => deliveryContent(props.fulfillment, props.lines, props.truncated))
const cards = computed(() => deliveryCards(props.fulfillment, props.items, props.lines, props.truncated))
const contentId = useId()
// Only row numbers are kept for this mounted receipt. No keys or markers go into browser storage.
const marked = ref(new Set<number>())
const visible = ref(false)
const copied = ref(false)
const failed = ref(false)
const copying = ref(false)
const copyingIndex = ref<number | undefined>()
const failedIndex = ref<number | undefined>()
let attempt = 0
let hideTimer: number | undefined
let copyTimer: number | undefined

function conceal() {
  attempt++
  copying.value = false
  copyingIndex.value = undefined
  visible.value = false
  failed.value = false
  failedIndex.value = undefined
  copied.value = false
  window.clearTimeout(hideTimer)
  window.clearTimeout(copyTimer)
}
function toggle() {
  if (visible.value) return conceal()
  window.clearTimeout(hideTimer)
  visible.value = true
  hideTimer = window.setTimeout(conceal, 60_000)
}
async function copy(index?: number) {
  if (!value.value || props.truncated || copying.value) return
  const text = index === undefined ? value.value : cards.value[index]
  if (!text) return
  const current = ++attempt
  copying.value = true
  copyingIndex.value = index
  failed.value = false
  failedIndex.value = undefined
  copied.value = false
  window.clearTimeout(copyTimer)
  try {
    await copyText(text)
    if (current !== attempt) return
    if (index === undefined) {
      copied.value = true
      marked.value = new Set(cards.value.map((_, cardIndex) => cardIndex))
      copyTimer = window.setTimeout(() => { copied.value = false }, 2000)
    } else {
      marked.value = new Set(marked.value).add(index)
    }
  } catch {
    if (current === attempt) {
      failed.value = true
      failedIndex.value = index
    }
  } finally {
    if (current === attempt) {
      copying.value = false
      copyingIndex.value = undefined
    }
  }
}
function checkHidden() {
  if (document.hidden) conceal()
}
watch([value, () => cards.value.length, () => props.truncated, () => props.fulfillment, () => props.items], () => {
  conceal()
  marked.value = new Set()
})
onMounted(() => {
  document.addEventListener('visibilitychange', checkHidden)
  window.addEventListener('pagehide', conceal)
})
onBeforeUnmount(() => {
  conceal()
  document.removeEventListener('visibilitychange', checkHidden)
  window.removeEventListener('pagehide', conceal)
})
</script>

<template>
  <div v-if="fulfillment.status === 'delivered' && (value || truncated)" class="uo-delivery uo-stack">
    <div v-if="cards.length" class="uo-line uo-note uo-batch-count" aria-live="polite" aria-atomic="true">
      <span>{{ t('unigift.ordersV3.copiedCount', { done: marked.size, count: cards.length }) }}</span>
    </div>
    <div v-else-if="value" :id="contentId" class="uo-code">
      <code v-if="visible" translate="no" dir="ltr">{{ value }}</code>
      <span v-else class="uo-actions uo-code-hint"><LockKeyhole aria-hidden="true" :size="17" />{{ t('unigift.orders.safe') }}</span>
    </div>
    <template v-if="truncated">
      <p class="uo-note">{{ t('orderDetail.fulfillmentTotalLines', { count: fulfillment.payload_line_count }) }}</p>
      <p class="uo-warning">{{ t('orderDetail.fulfillmentTruncatedHint') }}</p>
    </template>
    <div class="uo-actions">
      <button v-if="truncated" type="button" class="ug-button" :disabled="downloading" @click="$emit('download')">
        <Download aria-hidden="true" :size="16" />{{ downloading ? t('orderDetail.fulfillmentDownloading') : t('orderDetail.fulfillmentDownload') }}
      </button>
      <button v-else type="button" class="ug-button" aria-live="polite" aria-atomic="true" :aria-busy="copying && copyingIndex === undefined" :aria-disabled="copying" :disabled="copying" @click="copy()">
        <component :is="copied ? Check : Copy" :size="16" aria-hidden="true" />
        {{ copied ? t('orderDetail.fulfillmentCopied') : t(cards.length ? 'unigift.ordersV3.copyAll' : 'orderDetail.fulfillmentCopy') }}
      </button>
      <button v-if="value" type="button" class="ug-button ug-button--quiet" :aria-expanded="visible" :aria-controls="contentId" @click="toggle">
        <component :is="visible ? EyeOff : Eye" :size="16" aria-hidden="true" />
        {{ visible ? t('unigift.orders.hide') : t('unigift.orders.show') }}
      </button>
    </div>
    <p v-if="failed && failedIndex === undefined" class="uo-error" role="alert">{{ t(visible ? 'unigift.orders.manualCopy' : 'unigift.orders.showToCopy', { show: t('unigift.orders.show') }) }}</p>
    <template v-if="cards.length">
      <p class="uo-note">{{ t('unigift.ordersV3.batchHint') }}</p>
      <ol :id="contentId" class="uo-batch">
        <li v-for="n in cards.length" :key="n" class="uo-batch-item" :class="{ 'uo-batch-done': marked.has(n - 1) }">
          <span class="uo-batch-label">
            <LockKeyhole v-if="!visible" aria-hidden="true" :size="15" />
            {{ t('unigift.ordersV3.card', { n }) }}
          </span>
          <button class="uo-link" type="button" aria-live="polite" aria-atomic="true" :aria-busy="copying && copyingIndex === n - 1"
            :aria-disabled="copying" :disabled="copying" :aria-label="t(marked.has(n - 1) ? 'unigift.ordersV3.copiedCard' : 'unigift.ordersV3.copyCard', { n })"
            @click="copy(n - 1)">
            <component :is="marked.has(n - 1) ? Check : Copy" :size="16" aria-hidden="true" />
            {{ t(marked.has(n - 1) ? 'orderDetail.fulfillmentCopied' : 'unigift.ordersV3.copyRow') }}
          </button>
          <p v-if="failed && failedIndex === n - 1" class="uo-error" role="alert">{{ t(visible ? 'unigift.orders.manualCopy' : 'unigift.orders.showToCopy', { show: t('unigift.orders.show') }) }}</p>
          <code v-if="visible" translate="no" dir="ltr">{{ cards[n - 1] }}</code>
        </li>
      </ol>
    </template>
    <p class="uo-note">{{ t('unigift.orders.private') }}</p>
  </div>
</template>
