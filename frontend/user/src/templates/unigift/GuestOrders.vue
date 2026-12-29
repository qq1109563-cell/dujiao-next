<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, ChevronRight, LoaderCircle, Search, X } from 'lucide-vue-next'
import { Badge } from '@/components/ui/badge'
import PaginationNav from '../../components/PaginationNav.vue'
import { useGuestOrders } from '../../composables/useGuestOrders'
import { getLocalizedText } from '../../utils/resellerSiteConfig'
import OrderGuestFields from './components/OrderGuestFields.vue'
import OrderPage from './components/OrderPage.vue'
import { orderDestination, paymentDestination } from './orders'

const { t, locale } = useI18n()
const {
  savedAuth, email, orderPassword, orderNo, loading, error, orders, pagination,
  hasSavedAuth, clearSaved, handleSearch, retryLoadOrders, failedPage, emptyMessage, changePage,
  statusLabel, statusVariant, formatMoney, formatDiscountMoney, hasDiscountAmount, hasDiscount, formatDate,
} = useGuestOrders()
const submittedNumber = ref('')
const numberOpen = ref(false)
const numberInput = ref<HTMLInputElement>()
const form = ref<HTMLFormElement>()
const resultArea = ref<HTMLElement>()
const errorText = ref<HTMLElement>()
const pending = ref(false)
const busy = computed(() => loading.value || pending.value)
const showResults = computed(() => hasSavedAuth.value && !!email.value && !!orderPassword.value
  && !!savedAuth.value.email && savedAuth.value.email === email.value && savedAuth.value.order_password === orderPassword.value
  && submittedNumber.value === orderNo.value)
// The composable queues a saved lookup in its mount hook. Only bridge a
// pending state when that lookup has not started yet.
onMounted(() => { pending.value = hasSavedAuth.value && !loading.value })
watch(loading, started => { if (started) pending.value = false }, { flush: 'sync' })

watch(busy, current => {
  if (current || !showResults.value) return
  const target = errorText.value || resultArea.value
  if (!target) return
  // Only scroll as far as needed to uncover the first order or the recovery action.
  const firstRow = target.querySelector('article') || target
  firstRow.scrollIntoView({ block: 'nearest' })
}, { flush: 'post' })

async function search(all = false) {
  if (busy.value) return
  // Use native validity without showing a second, browser-language popup over the translated feedback.
  if (!form.value?.checkValidity()) {
    form.value?.querySelector<HTMLInputElement>('input:invalid')?.focus()
    return
  }
  if (all) {
    orderNo.value = ''
    numberOpen.value = false
  }
  submittedNumber.value = orderNo.value
  pending.value = true
  try {
    await handleSearch()
  } finally {
    pending.value = false
  }
}

async function turnPage(page: number) {
  if (busy.value || page < 1 || page > pagination.value.total_page) return
  pending.value = true
  try {
    await changePage(page)
  } finally {
    pending.value = false
  }
}

async function retry() {
  if (busy.value) return
  pending.value = true
  try {
    await retryLoadOrders()
  } finally {
    pending.value = false
  }
}

function clear() {
  pending.value = false
  submittedNumber.value = ''
  numberOpen.value = false
  clearSaved()
  form.value?.querySelector('input')?.focus()
}

function clearNumber() {
  orderNo.value = ''
  numberInput.value?.focus()
}

type SummaryItem = { title?: Record<string, string>; quantity?: number }
function itemSummary(order: { items?: SummaryItem[]; children?: { items?: SummaryItem[] }[] }) {
  const items = order.items?.length ? order.items : order.children?.flatMap(child => child.items ?? [])
  if (!items?.length) return ''
  const first = items[0]
  const title = getLocalizedText(first?.title, locale.value)
  if (!title) return ''
  const quantity = first?.quantity ? ' × ' + first.quantity : ''
  const more = items.length > 1 ? ' ' + t('unigift.lookupExtra.more', { count: items.length }) : ''
  return title + quantity + more
}
const rows = computed(() => orders.value.map(order => ({ order, summary: itemSummary(order) })))
</script>

<template>
  <OrderPage class="uo-narrow uo-lookup" :title="t('guestOrders.title')">
    <template #action>
      <RouterLink to="/me/orders" class="uo-link">{{ t('unigift.orders.account') }}<ChevronRight aria-hidden="true" :size="16" /></RouterLink>
    </template>
    <div class="uo-stack">
      <form ref="form" class="uo-panel uo-stack" :aria-busy="busy" novalidate @submit.prevent="search()">
        <p class="uo-note">{{ t('unigift.orders.verifyHelp') }}</p>
        <OrderGuestFields v-model:email="email" v-model:secret="orderPassword" lookup :disabled="busy">
          <details class="uo-number uo-span" :open="numberOpen" @toggle="numberOpen = ($event.target as HTMLDetailsElement).open">
            <summary class="uo-actions">
              <span>{{ t('guestOrders.orderNoPlaceholder') }}</span>
              <strong v-if="orderNo && !numberOpen">{{ orderNo }}</strong>
              <ChevronDown aria-hidden="true" :size="16" />
            </summary>
            <div class="uo-reveal">
              <input ref="numberInput" v-model.trim="orderNo" class="uo-input" type="text" :aria-label="t('guestOrders.orderNoPlaceholder')"
                autocomplete="off" autocapitalize="off" autocorrect="off" :spellcheck="false" :disabled="busy" />
              <button v-if="orderNo" type="button" :disabled="busy" class="uo-icon-button" @click="clearNumber"
                :aria-label="t('unigift.lookupExtra.clearNumber')"><X :size="17" aria-hidden="true" /></button>
            </div>
          </details>
        </OrderGuestFields>
        <div v-if="error && !busy && showResults" ref="errorText" class="uo-recover">
          <p class="uo-error" role="alert">{{ error }}</p>
          <button v-if="failedPage" type="button" class="uo-link" @click="retry">
            {{ t('errorBoundary.retry') }}<ChevronRight aria-hidden="true" :size="16" />
          </button>
          <button v-if="orderNo" type="button" class="uo-link uo-all-orders" @click="search(true)">
            {{ t('unigift.lookupExtra.allOrders') }}<ChevronRight aria-hidden="true" :size="16" />
          </button>
        </div>
        <div class="uo-actions">
          <button type="submit" class="ug-button" :disabled="busy">
            <LoaderCircle v-if="busy" class="uo-spinner" aria-hidden="true" :size="17" />
            <Search v-else aria-hidden="true" :size="17" />{{ busy ? t('guestOrders.searching') : t('guestOrders.search') }}
          </button>
          <button v-if="hasSavedAuth" type="button" class="uo-link" @click="clear">{{ t('unigift.orders.clear') }}</button>
        </div>
        <p v-if="hasSavedAuth" class="uo-note">{{ t('unigift.orders.privacy') }}</p>
      </form>
      <span class="sr-only" role="status">
        <template v-if="busy">{{ t('guestOrders.searching') }}</template>
        <template v-else-if="showResults && error">{{ error }}</template>
        <template v-else-if="showResults && !error && orders.length">{{ t('unigift.lookupExtra.results') }} {{ pagination.total || orders.length }}</template>
      </span>
      <section v-if="showResults && (!error || orders.length)" ref="resultArea" class="uo-results" :aria-busy="busy" :aria-label="t('unigift.lookupExtra.results')">
        <div v-if="busy" class="theme-skeleton uo-loading" />
        <template v-else-if="orders.length">
          <h2 class="uo-result-count">{{ t('unigift.lookupExtra.results') }} <span>{{ pagination.total || orders.length }}</span></h2>
          <div class="uo-panel uo-lines">
            <article v-for="{ order, summary } in rows" :key="order.order_no" class="uo-result uo-line">
              <div class="uo-stack uo-compact">
                <h3 v-if="summary" class="uo-item-summary" :title="summary">{{ summary }}</h3>
                <div class="uo-actions">
                  <strong>{{ formatMoney(order.total_amount, order.currency) }}</strong>
                  <Badge :variant="statusVariant(order.status)">{{ statusLabel(order.status) }}</Badge>
                </div>
                <p v-if="hasDiscount(order)" class="uo-actions uo-note">
                  <span v-if="hasDiscountAmount(order.discount_amount)">
                    {{ t('orderDetail.couponDiscountLabel') }} {{ formatDiscountMoney(order.discount_amount, order.currency) }}
                  </span>
                  <span v-if="hasDiscountAmount(order.promotion_discount_amount)">
                    {{ t('orderDetail.promotionDiscountLabel') }} {{ formatDiscountMoney(order.promotion_discount_amount, order.currency) }}
                  </span>
                </p>
                <p class="uo-note">{{ t('orders.orderNo') }} {{ order.order_no }}</p>
                <p class="uo-note">{{ formatDate(order.created_at) }}</p>
              </div>
              <div class="uo-actions">
                <RouterLink :to="orderDestination(order.order_no, true)" class="ug-button ug-button--quiet">{{ t('guestOrders.viewDetails') }}</RouterLink>
                <RouterLink v-if="order.status === 'pending_payment'" :to="paymentDestination(order.order_no, true)" class="ug-button">
                  {{ t('guestOrders.payNow') }}
                </RouterLink>
              </div>
            </article>
          </div>
          <PaginationNav compact :scroll-top="false" :current-page="pagination.page" :total-pages="pagination.total_page" :loading="busy" @change-page="turnPage" />
        </template>
        <div v-else class="uo-panel uo-empty uo-stack uo-compact" role="status">
          <h2>{{ emptyMessage }}</h2>
          <p class="uo-note">{{ t('unigift.lookupExtra.emptyHint') }}</p>
        </div>
      </section>
      <RouterLink class="uo-link" to="/about">{{ t('unigift.orders.support') }}<ChevronRight aria-hidden="true" :size="16" /></RouterLink>
    </div>
  </OrderPage>
</template>

<style scoped>
.uo-number > summary { width: 100%; flex-wrap: nowrap; font-weight: 510; }
.uo-number[open] summary, .uo-number > summary:hover { color: var(--ug-text); }
.uo-number > summary svg { flex: none; margin-left: auto; }
.uo-number > summary strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ug-text); }
.uo-number > summary span { flex: none; }
.uo-recover, .uo-results { scroll-margin-top: calc(var(--ug-header) + env(safe-area-inset-top, 0px) + 20px); }
.uo-result:first-child { scroll-margin-top: calc(var(--ug-header) + env(safe-area-inset-top, 0px) + 68px + var(--uo-pad)); }
.uo-recover { border-left: 2px solid #af2424; padding-left: 12px; }
.uo-recover .uo-link { text-align: left; }
.uo-result-count { display: flex; align-items: center; gap: 10px; margin: 8px 0 14px; }
.uo-result-count span { color: var(--ug-muted); font-size: 15px; font-weight: 500; }
.uo-lookup :deep(.uo-field input:not([aria-invalid=true])), .uo-number .uo-input {
  background: #f9f9fb;
  border-color: #909099;
}
.uo-lookup :deep(.uo-field input:not([aria-invalid=true]):focus), .uo-number .uo-input:focus {
  background: var(--ug-surface);
  border-color: var(--ug-accent);
}
.uo-item-summary {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-size: 17px;
  letter-spacing: -.02em;
  text-wrap: pretty;
}
.uo-result > .uo-stack { flex: 1 1 300px; }
.uo-result > .uo-actions { gap: 8px; }
.uo-result .uo-note { line-height: 1.4; }
@media (min-width: 621px) {
  .uo-lookup form > .uo-actions { gap: 22px; }
  .uo-lookup form > .uo-actions .ug-button { min-width: 178px; }
}
@media (max-width: 620px) {
  .uo-result { row-gap: 14px; }
  .uo-result > .uo-actions { width: 100%; }
  .uo-result .ug-button { flex: 1 1 auto; }
}
@media (prefers-reduced-motion: no-preference) {
  .uo-spinner { animation: order-progress .85s linear infinite; }
  @keyframes order-progress { to { transform: rotate(1turn); } }
}
</style>
