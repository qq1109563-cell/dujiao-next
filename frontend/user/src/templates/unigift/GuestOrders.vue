<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, ChevronRight, Search } from 'lucide-vue-next'
import { Badge } from '@/components/ui/badge'
import PaginationNav from '../../components/PaginationNav.vue'
import { useGuestOrders } from '../../composables/useGuestOrders'
import OrderGuestFields from './components/OrderGuestFields.vue'
import OrderPage from './components/OrderPage.vue'
import { orderDestination, paymentDestination } from './orders'

const { t } = useI18n()
const {
  savedAuth, email, orderPassword, orderNo, loading, error, orders, pagination,
  hasSavedAuth, clearSaved, handleSearch, emptyMessage, changePage,
  statusLabel, statusVariant, formatMoney, formatDiscountMoney, hasDiscountAmount, hasDiscount, formatDate,
} = useGuestOrders()
const submittedNumber = ref('')
const searchPending = ref(false)
const busy = computed(() => loading.value || searchPending.value)
const showResults = computed(() => hasSavedAuth.value && !!email.value && !!orderPassword.value
  && !!savedAuth.value.email && savedAuth.value.email === email.value && savedAuth.value.order_password === orderPassword.value
  && submittedNumber.value === orderNo.value)
const searched = ref(false)
watch(loading, (current, previous) => {
  if (!current && previous && hasSavedAuth.value) searched.value = true
})

async function search() {
  if (busy.value) return
  submittedNumber.value = orderNo.value
  searchPending.value = true
  try {
    await handleSearch()
    searched.value = true
  } finally {
    searchPending.value = false
  }
}

function clear() {
  submittedNumber.value = ''
  searched.value = false
  clearSaved()
}
</script>

<template>
  <OrderPage class="uo-narrow uo-lookup" :title="t('guestOrders.title')">
    <template #action>
      <RouterLink to="/me/orders" class="uo-link">{{ t('unigift.orders.account') }}<ChevronRight aria-hidden="true" :size="16" /></RouterLink>
    </template>
    <div class="uo-stack">
      <form class="uo-panel uo-stack" @submit.prevent="search">
        <p class="uo-note">{{ t('unigift.orders.verifyHelp') }}</p>
        <OrderGuestFields v-model:email="email" v-model:secret="orderPassword" :disabled="busy">
          <details class="uo-number uo-span">
            <summary class="uo-actions">
              {{ t('guestOrders.orderNoPlaceholder') }}
              <strong v-if="orderNo">{{ orderNo }}</strong>
              <ChevronDown aria-hidden="true" :size="16" />
            </summary>
            <input v-model.trim="orderNo" class="uo-input" type="text" :aria-label="t('guestOrders.orderNoPlaceholder')"
              autocomplete="off" autocapitalize="off" :spellcheck="false" :disabled="busy" />
          </details>
        </OrderGuestFields>
        <p v-if="error && !busy && showResults" class="uo-error" role="alert">{{ error }}</p>
        <div class="uo-actions">
          <button type="submit" class="ug-button" :disabled="busy">
            <Search aria-hidden="true" :size="17" />{{ busy ? t('guestOrders.searching') : t('guestOrders.search') }}
          </button>
          <button v-if="hasSavedAuth" type="button" class="uo-link" :disabled="busy" @click="clear">{{ t('unigift.orders.clear') }}</button>
        </div>
        <p v-if="hasSavedAuth" class="uo-note">{{ t('unigift.orders.privacy') }}</p>
      </form>
      <section v-if="showResults && !error" class="uo-results" :aria-busy="busy" aria-live="polite">
        <div v-if="busy" class="theme-skeleton uo-loading" />
        <template v-else-if="orders.length">
          <div class="uo-panel uo-lines">
            <article v-for="order in orders" :key="order.order_no" class="uo-result uo-line">
              <div class="uo-stack uo-compact">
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
          <PaginationNav compact :current-page="pagination.page" :total-pages="pagination.total_page" :loading="busy" @change-page="changePage" />
        </template>
        <p v-else-if="searched" class="uo-panel uo-note">{{ emptyMessage }}</p>
      </section>
      <RouterLink class="uo-link" to="/about">{{ t('unigift.orders.support') }}<ChevronRight aria-hidden="true" :size="16" /></RouterLink>
    </div>
  </OrderPage>
</template>
