<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Clock3, PackageOpen, ReceiptText, RefreshCw } from 'lucide-vue-next'
import { userOrderAPI } from '../../../api'
import { useUserProfileStore } from '../../../stores/userProfile'
import { useUserAuthStore } from '../../../stores/userAuth'
import { getLocalizedText } from '../../../utils/resellerSiteConfig'
import { getImageUrl } from '../../../utils/image'
import { formatSale } from '../catalog'
import { orderStatusLabel, orderStatusVariant } from '../../../utils/status'
import { orderDestination, paymentDestination } from '../orders'
import PaginationNav from '../../../components/PaginationNav.vue'

interface OrderItem { title?: Record<string, string>; quantity?: number; sku_snapshot?: { image?: string } }
interface Order {
  order_no: string
  status?: string
  total_amount?: string
  currency?: string
  created_at?: string
  items?: OrderItem[]
  children?: { items?: OrderItem[] }[]
}
const profile = useUserProfileStore()
const auth = useUserAuthStore()
const { t, locale } = useI18n()
const pending = ref(false)
const awaiting = ref<Order[]>([])
const page = ref(1)
const pages = ref(1)
const fetching = ref(false)
const unavailable = ref(false)
const broken = ref(new Set<string>())
const loading = computed(() => pending.value ? fetching.value : profile.loadingOrders)
const error = computed(() => pending.value ? unavailable.value : Boolean(profile.ordersError))
const orderList = computed<Order[]>(() => pending.value ? awaiting.value : profile.recentOrders)
const rows = computed(() => orderList.value.map(order => {
  const items = order.items?.length ? order.items : order.children?.flatMap(child => child.items ?? []) ?? []
  const first = items[0]
  const date = new Date(order.created_at || '')
  const delivered = ['delivered', 'partially_delivered', 'completed'].includes(order.status || '')
  return {
    order,
    title: getLocalizedText(first?.title, locale.value),
    quantity: first?.quantity,
    count: items.length,
    image: getImageUrl(first?.sku_snapshot?.image),
    status: orderStatusLabel(t, order.status),
    tone: orderStatusVariant(order.status),
    date: Number.isFinite(date.getTime()) ? date.toLocaleString(locale.value, { dateStyle: 'medium', timeStyle: 'short' }) : '',
    action: t(delivered ? 'unigift.memberV3.delivery' : 'orders.viewDetails'),
  }
}))
let sequence = 0
async function fetchPending(target: number) {
  const current = ++sequence
  const account = auth.user?.id
  fetching.value = true
  unavailable.value = false
  try {
    const { data } = await userOrderAPI.list({ page: target, page_size: 5, status: 'pending_payment' })
    if (current !== sequence || account !== auth.user?.id) return
    const last = Math.max(1, Number(data.pagination?.total_page) || 1)
    if (target > last) return await fetchPending(last)
    pages.value = last
    page.value = target
    awaiting.value = (data.data ?? []).filter((row: Order) => row.status === 'pending_payment')
  } catch {
    if (current === sequence) unavailable.value = true
  } finally {
    if (current === sequence) fetching.value = false
  }
}
function refresh() {
  if (pending.value) void fetchPending(page.value)
  else void profile.loadRecentOrders(5)
}
function switchFilter(nextPending: boolean) {
  if (pending.value === nextPending) return
  pending.value = nextPending
  if (nextPending) void fetchPending(1)
  else {
    sequence++
    fetching.value = false
    unavailable.value = false
    void profile.loadRecentOrders(5)
  }
}
onBeforeUnmount(() => { sequence++ })
</script>

<template>
  <section class="um-surface um-orders" aria-labelledby="um-orders-heading">
    <div class="um-line">
      <h2 id="um-orders-heading">{{ t('unigift.memberV3.orders') }}</h2>
      <RouterLink class="ug-link" to="/me/orders">{{ t('personalCenter.overview.viewAllOrders') }}<ChevronRight :size="15" aria-hidden="true" /></RouterLink>
    </div>
    <div class="um-filters">
      <div class="um-segment" role="group" :aria-label="t('orders.filters.status')">
        <button type="button" :aria-pressed="!pending" :disabled="loading" @click="switchFilter(false)">{{ t('unigift.memberV3.recent') }}</button>
        <button type="button" :aria-pressed="pending" :disabled="loading" @click="switchFilter(true)">{{ t('order.status.pending_payment') }}</button>
      </div>
      <button class="ug-icon" type="button" :aria-label="t('orders.filters.refresh')" :disabled="loading" @click="refresh"><RefreshCw :size="17" aria-hidden="true" /></button>
    </div>
    <div v-if="loading" class="um-loading theme-skeleton" role="status"><span class="sr-only">{{ t('common.loading') }}</span></div>
    <div v-else-if="error" class="um-empty" role="alert">
      <p>{{ t('unigift.memberV3.ordersError') }}</p>
      <button class="ug-button ug-button--quiet" type="button" @click="refresh">{{ t('errorBoundary.retry') }}</button>
    </div>
    <div v-else-if="!rows.length" class="um-empty">
      <Clock3 v-if="pending" :size="30" aria-hidden="true" /><PackageOpen v-else :size="32" aria-hidden="true" />
      <p>{{ pending ? t('unigift.memberV3.noMatching', { status: t('order.status.pending_payment') }) : t('orders.empty') }}</p>
      <RouterLink v-if="!pending" to="/products" class="ug-button">{{ t('orders.continueShopping') }}</RouterLink>
    </div>
    <template v-else>
      <div v-if="!pending" class="um-order-note um-muted">
        <span>{{ t('unigift.memberV3.hint') }}</span><span>{{ t('unigift.memberV3.total', { count: profile.ordersTotal }) }}</span>
      </div>
      <ul>
        <li v-for="row in rows" :key="row.order.order_no" class="um-order">
          <RouterLink :to="orderDestination(row.order.order_no, false)" class="um-order-details">
            <span class="um-item-art" aria-hidden="true">
              <img v-if="row.image && !broken.has(row.image)" :src="row.image" alt="" loading="lazy" @error="broken.add(row.image)" />
              <ReceiptText v-else :size="22" />
            </span>
            <span class="um-order-name">
              <strong>{{ row.title || row.order.order_no }}<template v-if="row.title && row.quantity"> × {{ row.quantity }}</template></strong>
              <small v-if="row.count > 1">{{ t('unigift.lookupExtra.more', { count: row.count }) }}</small>
              <span v-if="row.title" dir="ltr">{{ row.order.order_no }}</span>
              <time v-if="row.date" :datetime="row.order.created_at">{{ row.date }}</time>
            </span>
            <span class="um-amount">
              <strong v-if="row.order.total_amount != null" dir="ltr">{{ formatSale(row.order.total_amount, row.order.currency || '') }}</strong>
              <span :class="'um-' + row.tone">{{ row.status }}</span>
            </span>
            <span class="um-order-action">{{ row.action }}<ChevronRight :size="15" aria-hidden="true" /></span>
          </RouterLink>
          <RouterLink v-if="row.order.status === 'pending_payment'" :to="paymentDestination(row.order.order_no, false)" class="ug-button">{{ t('orders.payNow') }}</RouterLink>
        </li>
      </ul>
      <PaginationNav v-if="pending" :current-page="page" :total-pages="pages" :loading="fetching" compact @change-page="fetchPending" />
    </template>
  </section>
</template>
