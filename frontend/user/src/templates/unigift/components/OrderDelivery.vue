<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, Copy, Download, Eye, EyeOff, LockKeyhole } from 'lucide-vue-next'
import { copyText } from '../../../utils/clipboard'
import { deliveryContent } from '../orders'

const props = defineProps<{
  fulfillment: { status?: string; payload?: string; payload_line_count?: number }
  lines: string[]
  truncated: boolean
  downloading: boolean
}>()
defineEmits<{ download: [] }>()
const { t } = useI18n()
const value = computed(() => deliveryContent(props.fulfillment, props.lines, props.truncated))
const visible = ref(false)
const copied = ref(false)
const failed = ref(false)
const copying = ref(false)
let attempt = 0
let hideTimer: number | undefined
let copyTimer: number | undefined

function conceal() {
  attempt++
  copying.value = false
  visible.value = false
  failed.value = false
  copied.value = false
  window.clearTimeout(hideTimer)
  window.clearTimeout(copyTimer)
}
function toggle() {
  if (visible.value) return conceal()
  visible.value = true
  hideTimer = window.setTimeout(conceal, 60_000)
}
async function copy() {
  if (!value.value || props.truncated || copying.value) return
  const current = ++attempt
  copying.value = true
  failed.value = false
  copied.value = false
  window.clearTimeout(copyTimer)
  try {
    await copyText(value.value)
    if (current !== attempt) return
    copied.value = true
    copyTimer = window.setTimeout(() => { copied.value = false }, 2000)
  } catch {
    if (current === attempt) failed.value = true
  } finally {
    if (current === attempt) copying.value = false
  }
}
function checkHidden() {
  if (document.hidden) conceal()
}
watch([value, () => props.truncated], conceal)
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
    <div v-if="value" class="uo-code">
      <code v-if="visible" translate="no" dir="ltr">{{ value }}</code>
      <span v-else class="uo-actions"><LockKeyhole aria-hidden="true" :size="17" />{{ t('unigift.orders.safe') }}</span>
    </div>
    <template v-if="truncated">
      <p class="uo-note">{{ t('orderDetail.fulfillmentTotalLines', { count: fulfillment.payload_line_count }) }}</p>
      <p class="uo-warning">{{ t('orderDetail.fulfillmentTruncatedHint') }}</p>
    </template>
    <div class="uo-actions">
      <button v-if="truncated" type="button" class="ug-button" :disabled="downloading" @click="$emit('download')">
        <Download aria-hidden="true" :size="16" />{{ downloading ? t('orderDetail.fulfillmentDownloading') : t('orderDetail.fulfillmentDownload') }}
      </button>
      <button v-else type="button" class="ug-button" aria-live="polite" :aria-busy="copying" :aria-disabled="copying" @click="copy">
        <component :is="copied ? Check : Copy" :size="16" aria-hidden="true" />
        {{ copied ? t('orderDetail.fulfillmentCopied') : t('orderDetail.fulfillmentCopy') }}
      </button>
      <button v-if="value" type="button" class="ug-button ug-button--quiet" :aria-expanded="visible" @click="toggle">
        <component :is="visible ? EyeOff : Eye" :size="16" aria-hidden="true" />
        {{ visible ? t('unigift.orders.hide') : t('unigift.orders.show') }}
      </button>
    </div>
    <p v-if="failed" class="uo-error" role="alert">{{ t(visible ? 'unigift.orders.manualCopy' : 'unigift.orders.showToCopy', { show: t('unigift.orders.show') }) }}</p>
    <p class="uo-note">{{ t('unigift.orders.private') }}</p>
  </div>
</template>
