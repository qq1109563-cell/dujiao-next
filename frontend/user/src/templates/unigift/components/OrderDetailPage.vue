<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { CheckCircle2, Clock3, RefreshCw } from 'lucide-vue-next'
import { Badge } from '@/components/ui/badge'
import { guestOrderAPI, userOrderAPI } from '../../../api'
import { useGuestOrderDetail } from '../../../composables/useGuestOrderDetail'
import { useOrderDetail } from '../../../composables/useOrderDetail'
import { followsDelivery, paymentDestination, supportSummary } from '../orders'
import OrderCopy from './OrderCopy.vue'
import OrderProgress from './OrderProgress.vue'
import OrderGuestFields from './OrderGuestFields.vue'
import OrderPage from './OrderPage.vue'
import OrderReceipt from './OrderReceipt.vue'

const props = defineProps<{ guest?: boolean }>()
const { t } = useI18n()
// Only one composable is mounted. The guest service always requires its own credentials.
const detail = props.guest ? useGuestOrderDetail() : useOrderDetail()
const guestActions = 'auth' in detail ? detail : null
const memberActions = 'cancelOrder' in detail ? detail : null
const { loading, order, statusLabel, statusVariant, fulfillmentDownloading, handleDownloadFulfillment } = detail
const summary = computed(() => order.value ? supportSummary(order.value, {
  order: t('orders.orderNo'), state: t('payment.orderStatus'),
  amount: t('unigift.orders.total'), time: t('orderDetail.paidAtLabel'),
}, statusLabel(order.value.status), detail.formatDate(order.value.paid_at)) : '')
// For a single completed delivery, put the customer's next action above the mobile dock.
// Keep a multi-order or refund summary first so partial states are always visible.
const readyToCollect = computed(() => {
  if (!['completed', 'delivered'].includes(order.value?.status)) return false
  const parts = order.value.children || []
  if (parts.length > 1 || (parts.length && order.value.fulfillment)) return false
  return (parts[0] || order.value).fulfillment?.status === 'delivered'
})
const busy = ref(false)
const visible = ref(false)
const pollLimit = 12
let checksLeft = pollLimit
const paused = ref(false)
function updateVisibility() { visible.value = !document.hidden }
onMounted(() => {
  updateVisibility()
  document.addEventListener('visibilitychange', updateVisibility)
})
onBeforeUnmount(() => document.removeEventListener('visibilitychange', updateVisibility))

// The gateway often redirects while delivery is still running. Poll only while the original
// receipt is on screen. Never put a response back after clearing guest details or changing orders.
watch([order, visible, loading, busy], ([current, foreground, fetching, interacting], _, cleanup) => {
  if (!foreground || fetching || interacting || !current?.order_no || !followsDelivery(current.status)) return
  if (guestActions && guestActions.viewState.value !== 'detail') return
  if (!checksLeft) { paused.value = true; return }
  let stopped = false
  const timer = window.setTimeout(async () => {
    if (stopped || document.hidden || order.value !== current || !followsDelivery(current.status)) return
    if (guestActions && (!guestActions.auth.value.email || !guestActions.auth.value.order_password)) return
    checksLeft--
    try {
      const opts = { silentBusinessError: true }
      const result = guestActions
        ? await guestOrderAPI.detail(current.order_no, guestActions.auth.value, opts)
        : await userOrderAPI.detail(current.order_no, opts)
      const fresh = result.data.data
      if (!stopped && !document.hidden && order.value === current && fresh?.order_no === current.order_no) {
        order.value = fresh
      } else if (!stopped) {
        checksLeft = 0
        paused.value = true
      }
    } catch {
      // Keep the last confirmed state. Manual refresh still uses the regular authentication flow.
      if (!stopped) {
        checksLeft = 0
        paused.value = true
      }
    }
  }, 10_000)
  cleanup(() => { stopped = true; window.clearTimeout(timer) })
})

async function cancel() {
  if (busy.value || !memberActions) return
  busy.value = true
  try {
    await memberActions.cancelOrder()
  } finally {
    busy.value = false
  }
}

async function refresh() {
  if (busy.value) return
  checksLeft = pollLimit
  paused.value = false
  busy.value = true
  try {
    if (guestActions) await guestActions.handleAuthSubmit()
    else await memberActions?.debouncedLoadOrder()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <OrderPage class="uo-narrow" :class="{ 'uo-collect': readyToCollect }" :title="t('orderDetail.title')" :back="guest ? '/guest/orders' : '/me/orders'"
    :back-text="guest ? t('guestOrderDetail.backSearch') : t('payment.backToOrders')">
    <template #action>
      <div v-if="readyToCollect" class="uo-ready" aria-live="polite">
        <Badge :variant="statusVariant(order.status)">{{ statusLabel(order.status) }}</Badge>
      </div>
    </template>
    <div v-if="loading" class="theme-skeleton uo-loading" role="status"><span class="sr-only">{{ t('common.loading') }}</span></div>
    <form v-else-if="guestActions && guestActions.viewState.value === 'auth'" class="uo-panel uo-stack" @submit.prevent="refresh">
      <h2>{{ t('unigift.orders.verify') }}</h2>
      <p class="uo-note">{{ t('unigift.orders.verifyHelp') }}</p>
      <OrderGuestFields v-model:email="guestActions.auth.value.email" v-model:secret="guestActions.auth.value.order_password" />
      <p v-if="guestActions.authError.value && guestActions.authError.value !== t('guestOrderDetail.authRequired')" class="uo-error" role="alert">
        {{ guestActions.authError.value }}
      </p>
      <div class="uo-actions">
        <button type="submit" class="ug-button" :disabled="busy">{{ t('guestOrders.search') }}</button>
        <button type="button" class="uo-link" @click="guestActions.clearAuth()">{{ t('unigift.orders.clear') }}</button>
      </div>
    </form>
    <div v-else-if="!order" class="uo-panel uo-blank">
      <h2>{{ guest ? t('guestOrderDetail.notFound') : t('orderDetail.notFound') }}</h2>
      <button type="button" class="ug-button" :disabled="busy" @click="refresh">{{ t('errorBoundary.retry') }}</button>
    </div>
    <div v-else class="uo-stack">
      <section class="uo-panel uo-stack uo-receipt-summary">
        <div class="uo-line">
          <h2 class="uo-actions">
            <CheckCircle2 v-if="['completed', 'delivered'].includes(order.status)" aria-hidden="true" class="uo-success" />
            <Clock3 v-else-if="order.status === 'pending_payment'" aria-hidden="true" />
            {{ t('unigift.orders.total') }} {{ detail.formatMoney(order.total_amount, order.currency) }}
          </h2>
          <div class="uo-status" aria-live="polite"><Badge :variant="statusVariant(order.status)">{{ statusLabel(order.status) }}</Badge></div>
        </div>
        <OrderProgress :order="order" />
        <p v-if="paused && followsDelivery(order.status)" class="uo-warning" role="status">
          {{ t(order.status === 'pending_payment' ? 'unigift.ordersV3.unconfirmed' : 'unigift.ordersV3.paused') }}
          <RouterLink class="uo-link" to="/about#contact">{{ t('unigift.ordersV3.support') }}</RouterLink>
        </p>
        <p v-else-if="['paid', 'fulfilling'].includes(order.status)" class="uo-success" role="status">{{ t('unigift.orders.progress') }}</p>
        <p v-else-if="order.status === 'partially_delivered'" class="uo-note" role="status">{{ t('unigift.ordersV3.partialHelp') }}</p>
        <div class="uo-line uo-note uo-receipt-info"><OrderCopy class="uo-receipt-copy" :text="order.order_no" /><time>{{ detail.formatDate(order.created_at) }}</time></div>
        <div v-if="followsDelivery(order.status)" class="uo-actions">
          <template v-if="order.status === 'pending_payment'">
            <RouterLink :to="paymentDestination(order.order_no, !!guest)" class="ug-button">{{ t('orderDetail.payNow') }}</RouterLink>
            <button v-if="memberActions" type="button" class="ug-button ug-button--quiet" :disabled="busy" @click="cancel">
              {{ t('orderDetail.cancel') }}
            </button>
          </template>
          <button type="button" class="uo-link" :disabled="busy" @click="refresh">
            <RefreshCw :size="15" aria-hidden="true" />{{ t('unigift.orders.refresh') }}
          </button>
        </div>
      </section>
      <OrderReceipt :order="order" :guest="guest" :helpers="detail" :downloading="fulfillmentDownloading"
        @download="handleDownloadFulfillment" />
      <section class="uo-panel uo-stack uo-compact uo-support">
        <div class="uo-line">
          <h2>{{ t('unigift.orders.support') }}</h2>
          <RouterLink class="uo-link" to="/about#contact">{{ t('unigift.ordersV3.support') }}</RouterLink>
        </div>
        <p v-if="summary" class="uo-note">{{ t('unigift.ordersV3.summaryHint') }}</p>
        <div class="uo-line">
          <OrderCopy v-if="summary" :text="summary" summary />
          <button v-if="guestActions" type="button" class="uo-link" @click="guestActions.clearAuth()">{{ t('unigift.orders.clear') }}</button>
        </div>
      </section>
    </div>
  </OrderPage>
</template>

<style scoped>
.uo-receipt-info { align-items: flex-start; }
.uo-receipt-copy { flex: 1 1 15rem; min-width: 0; }
.uo-receipt-copy :deep(.uo-copy-trigger) { max-width: 100%; }
.uo-receipt-copy :deep(.uo-copy-trigger > span) { overflow-wrap: anywhere; }
.uo-receipt-info time { flex: 0 1 auto; white-space: nowrap; }
@media (max-width: 480px) {
  .uo-receipt-info { gap: 0 8px; }
  .uo-receipt-copy { flex-basis: 100%; }
  .uo-receipt-info time { margin-left: 2px; white-space: normal; overflow-wrap: anywhere; }
}
</style>
