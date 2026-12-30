<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { CircleCheck, Clock3, RefreshCw } from 'lucide-vue-next'
import { usePayment } from '../../composables/usePayment'
import PaymentChannelSelector from '../../components/payment/PaymentChannelSelector.vue'
import OrderGuestFields from './components/OrderGuestFields.vue'
import OrderPage from './components/OrderPage.vue'
import OrderCopy from './components/OrderCopy.vue'
import OrderProgress from './components/OrderProgress.vue'
import OrderPaymentCode from './components/OrderPaymentCode.vue'
import OrderWallet from './components/OrderWallet.vue'
import { orderDestination, paymentState } from './orders'

const { t } = useI18n()
const route = useRoute()
const {
  loading, submitting, order, paymentResult, selectedChannelId, copied, walletAddressCopied,
  openedPayWindow, cachedPayment, guestAuth, guestAuthError, walletLoading, useBalance,
  backLink, isGuest, showGuestAuthForm, walletOnlyPayment, showBalanceOption, configReady, channels,
  selectedChannelName, cachedChannelName, resultChannelName, paymentResultTitle, paymentGuideTip,
  showPayLink, showTelegramPayHint, payLinkOpenedTip,
  cryptoWalletAddress, cryptoPaymentDetails, qrUsingPayLinkFallback, showQRCode, qrImageUrl,
  orderExpired, expiresAtMs, paymentAlert, countdownExpired, countdownText, showCountdown, showResultView, pollingActive, orderItems,
  customerFeeApplied, customerFeeAmountDisplay, payableAmountDisplay, walletBalanceDisplay,
  expectedWalletPaidDisplay, expectedOnlinePayDisplay, expectedOnlinePayCents, requiresOnlineChannel,
  paymentWalletPaidDisplay, paymentOnlinePayDisplay, isChannelDisabledForAmount, channelAmountLimitHint, canSubmitPayment,
  formatDate, statusLabel, formatMoney, hasDiscountAmount, formatDiscountMoney, getLocalizedText, orderItemSkuText, fulfillmentTypeLabelText,
  handleCopyPayLink, handleCopyWalletAddress, handleOpenPayLink, restoreCachedPayment, handleChangePaymentMethod,
  handlePayment, handleGuestAuthSubmit, handleRefresh,
} = usePayment()
const state = computed(() => paymentState(order.value?.status, orderExpired.value, countdownExpired.value))
const countdownUrgent = computed(() => {
  if (!showCountdown.value) return false
  const parts = String(countdownText.value ?? '').trim().split(':').map(Number)
  if (parts.length < 2 || parts.length > 3 || parts.some((part) => !Number.isFinite(part) || part < 0)) return false
  const [first = 0, second = 0, third = 0] = parts
  const totalSeconds = parts.length === 2
    ? first * 60 + second
    : first * 3600 + second * 60 + third
  return totalSeconds > 0 && totalSeconds <= 120
})
const missingReference = computed(() => !Object.entries(route.query).some(([key, value]) =>
  /^(?:amp;)*(?:order_no|out_trade_no|recharge_no)$/i.test(key) && String(value ?? '').trim()))
const waiting = ref(false)
const busy = computed(() => waiting.value || submitting.value || loading.value)
const canPay = computed(() => state.value === 'pay' && configReady.value && canSubmitPayment.value
  && !busy.value && !walletLoading.value && !(walletOnlyPayment.value && !showBalanceOption.value))

async function once(action: () => Promise<unknown>) {
  if (busy.value) return
  waiting.value = true
  try {
    await action()
  } finally {
    waiting.value = false
  }
}
</script>

<template>
  <OrderPage :title="t('unigift.orders.pay')" :back="backLink" :back-text="t('payment.backToOrders')">
    <section v-if="missingReference" class="uo-panel uo-blank">
      <h2>{{ t('unigift.orders.missing') }}</h2>
      <RouterLink class="ug-button" :to="backLink">{{ t('payment.backToOrders') }}</RouterLink>
    </section>
    <div v-else-if="loading" class="theme-skeleton uo-loading" role="status"><span class="sr-only">{{ t('common.loading') }}</span></div>
    <form v-else-if="showGuestAuthForm" class="uo-panel uo-stack uo-narrow" :aria-busy="busy" @submit.prevent="once(handleGuestAuthSubmit)">
      <h2>{{ t('unigift.orders.verify') }}</h2>
      <p class="uo-note">{{ t('unigift.orders.verifyHelp') }}</p>
      <OrderGuestFields v-model:email="guestAuth.email" v-model:secret="guestAuth.order_password" :disabled="busy" />
      <p v-if="guestAuthError && guestAuthError !== t('payment.guestAuthRequired')" class="uo-error" role="alert">{{ guestAuthError }}</p>
      <button class="ug-button" type="submit" :disabled="busy">{{ t('payment.guestAuthSubmit') }}</button>
    </form>
    <section v-else-if="!order" class="uo-panel uo-blank">
      <h2>{{ t('payment.orderNotFound') }}</h2>
      <button type="button" class="ug-button" :disabled="busy" @click="once(handleRefresh)">{{ t('errorBoundary.retry') }}</button>
    </section>
    <section v-else-if="state !== 'pay'" class="uo-panel uo-blank uo-pay-finish" :aria-live="state === 'expired' || state === 'canceled' ? 'assertive' : 'polite'" aria-atomic="true">
      <CircleCheck v-if="['paid', 'fulfilling', 'partially_delivered', 'completed', 'delivered'].includes(order.status)"
        class="uo-paid-mark" aria-hidden="true" :size="46" :stroke-width="1.65" />
      <h2 v-if="state === 'canceled'">{{ t('payment.orderCanceled') }}</h2>
      <h2 v-else-if="state === 'expired'">{{ t('payment.orderExpired') }}</h2>
      <h2 v-else-if="state === 'refresh'">{{ t('payment.countdownExpired') }}</h2>
      <h2 v-else>{{ statusLabel(order.status) }}</h2>
      <OrderProgress v-if="state === 'receipt'" :order="order" />
      <OrderCopy :text="order.order_no" />
      <p>{{ t('unigift.orders.total') }} {{ formatMoney(order.total_amount, order.currency) }}</p>
      <p v-if="paymentAlert?.level === 'success' && ['paid','fulfilling','partially_delivered','completed','delivered'].includes(order.status)" class="uo-success">{{ paymentAlert.message }}</p>
      <p v-if="state !== 'receipt'" class="uo-note">{{ t('unigift.ordersV3.safePayment') }}</p>
      <button v-if="state === 'refresh'" type="button" class="ug-button" :disabled="busy" @click="once(handleRefresh)">{{ t('payment.refreshStatus') }}</button>
      <button v-if="state === 'refresh' && showResultView" type="button" class="uo-link" :disabled="busy" @click="handleChangePaymentMethod">{{ t('payment.changeMethod') }}</button>
      <RouterLink class="ug-button ug-button--quiet" :to="orderDestination(order.order_no, isGuest)">{{ t('guestOrders.viewDetails') }}</RouterLink>
    </section>
    <div v-else class="uo-columns uo-pay">
      <div class="uo-pay-first">
        <span class="uo-stack uo-compact">
          <span class="uo-note">{{ t('payment.payableAmountLabel') }}</span>
          <strong>{{ payableAmountDisplay }}</strong>
        </span>
        <span v-if="showCountdown" class="uo-countdown" :class="{ 'uo-countdown--urgent': countdownUrgent }" role="timer" :aria-label="t('payment.countdownLabel')">
          <Clock3 :size="16" aria-hidden="true" />{{ countdownText }}
        </span>
      </div>
      <div class="uo-stack">
        <section v-if="showResultView" class="uo-panel uo-stack" role="region" :aria-busy="pollingActive" :aria-label="paymentResultTitle">
          <div class="uo-line">
            <h2>{{ paymentResultTitle }}</h2>
            <span class="uo-note">{{ resultChannelName }}</span>
          </div>
          <p class="uo-note">{{ paymentGuideTip }}</p>
          <p v-if="pollingActive" class="uo-note uo-polling" role="status" aria-live="polite"><span class="uo-polling__dot" aria-hidden="true" />{{ t('payment.pollingHint') }}</p>
          <OrderPaymentCode :key="paymentResult?.payment_id || paymentResult?.id" :show-qr="showQRCode" :qr-image="qrImageUrl"
            :fallback="qrUsingPayLinkFallback" :details="cryptoPaymentDetails" :wallet="cryptoWalletAddress"
            :copied="walletAddressCopied" @copy="handleCopyWalletAddress" />
          <template v-if="showPayLink && paymentResult?.pay_url">
            <div class="uo-actions">
              <button type="button" class="ug-button" :disabled="busy" @click="handleOpenPayLink">{{ t('payment.openPayLink') }}</button>
              <button type="button" class="ug-button ug-button--quiet" aria-live="polite" @click="handleCopyPayLink">
                {{ copied ? t('payment.copied') : t('payment.copyPayLink') }}
              </button>
            </div>
            <p v-if="openedPayWindow" class="uo-success" role="status">{{ payLinkOpenedTip }}</p>
            <p v-if="showTelegramPayHint" class="uo-note">{{ t('payment.telegramExternalHint') }}</p>
          </template>
          <p class="uo-note">{{ t('unigift.orders.keepOrder') }}</p>
          <button type="button" class="uo-link" :disabled="busy" @click="handleChangePaymentMethod">{{ t('payment.changeMethod') }}</button>
        </section>
        <section v-else class="uo-panel uo-stack">
          <h2>{{ t('payment.channelTitle') }}</h2>
          <p v-if="!configReady" class="uo-note">{{ t('common.loading') }}</p>
          <template v-else>
            <OrderWallet v-if="showBalanceOption" v-model="useBalance" :loading="walletLoading" :wallet-only="walletOnlyPayment"
              :wallet-balance="walletBalanceDisplay" :wallet-paid="expectedWalletPaidDisplay"
              :online-paid="expectedOnlinePayDisplay" :insufficient="expectedOnlinePayCents > 0" />
            <p v-else-if="walletOnlyPayment" class="uo-warning">{{ t('payment.walletOnlyHint') }}</p>
            <div v-if="cachedPayment" class="uo-stack uo-compact">
              <p class="uo-note">{{ t('payment.cachedHint', { channel: cachedChannelName }) }}</p>
              <button type="button" class="ug-button ug-button--quiet" :disabled="busy" @click="restoreCachedPayment">{{ t('payment.useCached') }}</button>
            </div>
            <p v-if="!requiresOnlineChannel" class="uo-note">{{ t('payment.walletPayOnly') }}</p>
            <p v-else-if="!walletOnlyPayment && !channels.length" class="uo-note">{{ t('checkout.noPaymentChannels') }}</p>
            <fieldset v-else-if="!walletOnlyPayment" :disabled="busy" :aria-label="t('checkout.paymentMethod')">
              <PaymentChannelSelector ink :channels="channels" v-model="selectedChannelId" :show-balance-option="showBalanceOption"
                :is-channel-disabled-for-amount="isChannelDisabledForAmount" :channel-amount-limit-hint="channelAmountLimitHint" />
            </fieldset>
          </template>
        </section>
        <section v-if="orderItems.length" class="uo-panel uo-lines uo-payment-items">
          <h2>{{ t('payment.itemsTitle') }}</h2>
          <div v-for="(item, index) in orderItems" :key="item.id || index" class="uo-line uo-result">
            <div>
              <h3>{{ getLocalizedText(item.title) }}</h3>
              <p class="uo-note">{{ t('orderDetail.quantityLabel') }} × {{ item.quantity }} · {{ fulfillmentTypeLabelText(item.fulfillment_type) }}</p>
              <p v-if="orderItemSkuText(item) !== t('productDetail.skuFallback')" class="uo-note">{{ orderItemSkuText(item) }}</p>
            </div>
            <strong>{{ formatMoney(item.total_price, order.currency) }}</strong>
          </div>
        </section>
      </div>
      <aside class="uo-panel uo-stack uo-summary uo-pay-summary">
        <div class="uo-line">
          <h2>{{ t('payment.orderInfo') }}</h2>
          <span v-if="showCountdown" class="uo-countdown" :class="{ 'uo-countdown--urgent': countdownUrgent }" role="timer" :aria-label="t('payment.countdownLabel')">
            <Clock3 :size="16" aria-hidden="true" />{{ countdownText }}
          </span>
        </div>
        <OrderCopy :text="order.order_no" />
        <OrderProgress :order="order" />
        <p class="uo-line">{{ t('unigift.orders.total') }}<strong>{{ formatMoney(order.total_amount, order.currency) }}</strong></p>
        <p v-if="hasDiscountAmount(order.discount_amount)" class="uo-line">{{ t('checkout.previewCoupon') }}<strong>{{ formatDiscountMoney(order.discount_amount, order.currency) }}</strong></p>
        <p v-if="hasDiscountAmount(order.promotion_discount_amount)" class="uo-line">{{ t('checkout.previewPromotion') }}<strong>{{ formatDiscountMoney(order.promotion_discount_amount, order.currency) }}</strong></p>
        <p v-if="hasDiscountAmount(order.wholesale_discount_amount)" class="uo-line">{{ t('checkout.previewWholesale') }}<strong>{{ formatDiscountMoney(order.wholesale_discount_amount, order.currency) }}</strong></p>
        <p v-if="hasDiscountAmount(order.member_discount_amount)" class="uo-line">{{ t('checkout.previewMemberDiscount') }}<strong>{{ formatDiscountMoney(order.member_discount_amount, order.currency) }}</strong></p>
        <p v-if="customerFeeApplied" class="uo-line">{{ t('payment.feeAmountLabel') }}<strong>{{ customerFeeAmountDisplay }}</strong></p>
        <p v-if="hasDiscountAmount(paymentResult?.wallet_paid_amount)" class="uo-line">{{ t('payment.walletDeductLabel') }}<strong>{{ paymentWalletPaidDisplay }}</strong></p>
        <p v-if="hasDiscountAmount(paymentResult?.online_pay_amount) && hasDiscountAmount(paymentResult?.wallet_paid_amount)" class="uo-line">{{ t('payment.onlinePayLabel') }}<strong>{{ paymentOnlinePayDisplay }}</strong></p>
        <p v-if="!showResultView && requiresOnlineChannel && selectedChannelId" class="uo-line">{{ t('payment.methodLabel') }}<strong>{{ selectedChannelName }}</strong></p>
        <p class="uo-line uo-total">{{ t('payment.payableAmountLabel') }}<strong>{{ payableAmountDisplay }}</strong></p>
        <p v-if="expiresAtMs" class="uo-note">{{ t('payment.expiresAt') }} {{ formatDate(new Date(expiresAtMs).toISOString()) }}</p>
        <p v-if="paymentAlert" :role="paymentAlert.level === 'error' ? 'alert' : 'status'" aria-live="polite" :class="paymentAlert.level === 'error' ? 'uo-error' : paymentAlert.level === 'warning' ? 'uo-warning' : 'uo-note'">{{ paymentAlert.message }}</p>
        <p v-if="!showResultView && pollingActive" class="uo-note">{{ t('payment.pollingHint') }}</p>
        <button v-if="!showResultView" type="button" class="ug-button" :disabled="!canPay" @click="canPay && once(handlePayment)">
          {{ busy ? t('payment.submitting') : t('payment.submitButton') }}
        </button>
        <button type="button" class="ug-button ug-button--quiet" :disabled="busy" @click="once(handleRefresh)">
          <RefreshCw aria-hidden="true" :size="16" />{{ t('payment.refreshStatus') }}
        </button>
      </aside>
    </div>
  </OrderPage>
</template>
