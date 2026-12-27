<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy } from 'lucide-vue-next'

const props = defineProps<{
  showQr: boolean
  qrImage: string
  fallback: boolean
  details: Array<{ key: string; label: string; value: string; detail?: string }>
  wallet: string
  copied: boolean
}>()
defineEmits<{ copy: [] }>()
const { t } = useI18n()
const failed = ref(false)
let timer: number | undefined
watch(() => [props.showQr, props.qrImage], () => {
  window.clearTimeout(timer)
  failed.value = false
  if (props.showQr && !props.qrImage) timer = window.setTimeout(() => { failed.value = true }, 3500)
}, { immediate: true })
onBeforeUnmount(() => window.clearTimeout(timer))
</script>

<template>
  <div v-if="showQr" class="uo-qr">
    <p v-if="failed" role="alert" class="uo-warning">{{ t('unigift.orders.qrError') }}</p>
    <img v-else-if="qrImage" :src="qrImage" :alt="t('payment.qrCodeLabel')" width="220" height="220" @error="failed = true" />
    <div v-else class="theme-skeleton uo-qr-placeholder" />
    <p v-if="fallback" class="uo-note">{{ t('payment.qrFallbackHint') }}</p>
  </div>
  <div v-if="details.length" class="uo-stack uo-compact">
    <p v-for="item in details" :key="item.key" class="uo-line">
      <span>{{ item.label }}</span>
      <strong dir="ltr">{{ item.value }}<span v-if="item.detail"> ({{ item.detail }})</span></strong>
    </p>
    <button v-if="wallet" type="button" class="ug-button ug-button--quiet" aria-live="polite" @click="$emit('copy')">
      <Copy :size="16" aria-hidden="true" />{{ copied ? t('payment.copied') : t('payment.copyWalletAddress') }}
    </button>
  </div>
</template>
