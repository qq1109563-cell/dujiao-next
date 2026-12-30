<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, Gift, Tag } from 'lucide-vue-next'
import { useCheckout } from '../../composables/useCheckout'
import ImageCaptcha from '../../components/captcha/ImageCaptcha.vue'
import TurnstileCaptcha from '../../components/captcha/TurnstileCaptcha.vue'
import CheckoutManualForm from '../../components/checkout/CheckoutManualForm.vue'
import PaymentChannelSelector from '../../components/payment/PaymentChannelSelector.vue'
import OrderPage from './components/OrderPage.vue'
import OrderEmpty from './components/OrderEmpty.vue'
import GiftArt from './components/GiftArt.vue'
import OrderGuestFields from './components/OrderGuestFields.vue'
import OrderWallet from './components/OrderWallet.vue'
import { appleFace, hidePrice, formatSale } from './catalog'
import { isStockResponse } from './orders'

const { t } = useI18n()
const {
  userAuthStore, formatPrice, getLocalizedText, isBuyNowMode, cartItems, totalItems, cartItemKey,
  checkoutItemImage, itemSkuDisplay, itemStockExceeded, itemStockHint,
  checkoutItemPriceParts, checkoutItemOriginalPriceParts, checkoutItemHasPriceDiscount,
  manualFormProducts, manualFormData, submitAttempted, getManualFieldLabel, getManualFieldPlaceholder, manualFieldError,
  couponCode, isResellerTenant, guestEmail, guestPassword, guestEmailValid,
  guestCaptchaEnabled, captchaProvider, guestCaptchaPayload, guestTurnstileToken, guestTurnstileSiteKey,
  guestImageCaptchaRef, guestTurnstileRef, handleGuestCaptchaConfigStale,
  previewCurrency, previewOriginal, previewCoupon, previewPromotion, previewWholesale, previewMemberDiscount, previewTotal,
  priceHidden: hasMissingPrice,
  previewLoading, couponRefreshing, previewStatusText, hasPositiveAmount, formatDiscountPrice, checkoutAlert,
  showBalanceOption, walletLoading, walletBalance, useBalance, walletOnlyPayment,
  expectedWalletPaidDisplay, expectedOnlinePayDisplay, expectedOnlinePayCents,
  requiresOnlineChannel, paymentChannels, selectedChannelId, isChannelDisabledForAmount, channelAmountLimitHint,
  handleSelectChannel, submitting, canSubmit, handleSubmit,
} = useCheckout({ hidePrice, confirmQuote: true })

// String template refs are passed to the shared checkout composable for failed attempts.
void guestImageCaptchaRef
void guestTurnstileRef

const back = computed(() => {
  if (!isBuyNowMode.value) return '/cart'
  const item = cartItems.value[0]
  return item && appleFace(item) ? '/products/' + item.slug : '/products'
})
const outOfStock = computed(() => cartItems.value.some(itemStockExceeded))
const stockChanged = computed(() => isStockResponse(checkoutAlert.value?.message || ''))
const channelsEmpty = computed(() => !walletOnlyPayment.value && requiresOnlineChannel.value && !paymentChannels.value.length)
const guest = computed(() => !userAuthStore.isAuthenticated)
const mustSignIn = computed(() => guest.value && (walletOnlyPayment.value || cartItems.value.some(item => item.purchaseType === 'member')))
const showFields = computed(() => !hasMissingPrice.value && !outOfStock.value)
const submitDisabled = computed(() => !showFields.value || mustSignIn.value || !canSubmit.value || previewLoading.value
  || couponRefreshing.value || walletLoading.value)
const unavailableReason = computed(() => {
  if (hasMissingPrice.value) return t('unigift.orders.notForSale')
  if (outOfStock.value) return t('unigift.orders.soldOut')
  return t('unigift.orders.adjust')
})
const price = (parts: { integer?: string; decimal: string }) =>
  formatSale((parts.integer || '0') + parts.decimal, previewCurrency.value)

function chooseChannel(id: number) {
  handleSelectChannel(paymentChannels.value.find(channel => Number(channel.id) === id))
}

const alertId = computed(() => {
  if (previewLoading.value || couponRefreshing.value || stockChanged.value) return undefined
  if (checkoutAlert.value && (checkoutAlert.value.level === 'error' || !channelsEmpty.value)) return 'checkout-alert'
  return channelsEmpty.value ? 'checkout-payment-status' : undefined
})
</script>

<template>
  <OrderPage :title="t('unigift.orders.checkOrder')" :back="back" :back-text="!isBuyNowMode ? t('cart.title') : undefined"
    :step="cartItems.length && !isBuyNowMode ? 'checkout' : undefined">
    <OrderEmpty v-if="!cartItems.length" :expired="isBuyNowMode" />
    <div v-else class="uo-columns" :aria-busy="submitting || previewLoading || couponRefreshing || walletLoading">
      <div class="uo-stack">
        <section class="uo-panel uo-lines">
          <h2>{{ t('checkout.itemsTitle') }}</h2>
          <article v-for="item in cartItems" :key="cartItemKey(item)" class="uo-product">
            <div class="uo-cover">
              <GiftArt v-if="appleFace(item)" :product="{ slug: item.slug, images: [item.image] }" compact />
              <img v-else-if="checkoutItemImage(item)" :src="checkoutItemImage(item)" alt="" />
              <Gift v-else aria-hidden="true" />
            </div>
            <div class="uo-line uo-title-row">
              <div>
                <RouterLink class="uo-product-name" :title="getLocalizedText(item.title)" :to="{ name: 'product-detail', params: { slug: item.slug } }">
                  {{ getLocalizedText(item.title) }}
                </RouterLink>
                <p v-if="appleFace(item)" class="uo-note">{{ t('unigift.shopV3.usd') }} US${{ appleFace(item) }} × {{ item.quantity }}</p>
                <p v-else class="uo-note">{{ t('checkout.quantityLabel') }} × {{ item.quantity }}</p>
                <p v-if="itemSkuDisplay(item) !== t('productDetail.skuFallback')" class="uo-note">{{ itemSkuDisplay(item) }}</p>
                <p v-if="!hasMissingPrice && itemStockHint(item)" :class="itemStockExceeded(item) ? 'uo-error' : 'uo-note'">{{ itemStockHint(item) }}</p>
              </div>
              <div v-if="!hasMissingPrice" class="uo-prices">
                <strong>{{ price(checkoutItemPriceParts(item)) }}</strong>
                <del v-if="checkoutItemHasPriceDiscount(item)" class="uo-note">{{ price(checkoutItemOriginalPriceParts(item)) }}</del>
              </div>
            </div>
          </article>
          <p v-if="showFields && cartItems.some(appleFace)" class="uo-note">
            {{ t('unigift.orders.region') }}
            <RouterLink class="uo-link" to="/about#region" target="_blank" rel="noopener noreferrer">{{ t('unigift.hint') }}</RouterLink>
          </p>
        </section>
        <template v-if="showFields">
          <section v-if="guest" class="uo-panel uo-stack">
            <div class="uo-line">
              <h2>{{ mustSignIn ? t('productDetail.loginToBuy') : t('checkout.guestPurchase') }}</h2>
              <RouterLink class="uo-link" :to="{ path: '/auth/login', query: { redirect: $route.fullPath } }">
                {{ t('checkout.memberPurchase') }}
              </RouterLink>
            </div>
            <p v-if="walletOnlyPayment" class="uo-warning">{{ t('payment.walletOnlyHint') }}</p>
            <template v-else-if="!mustSignIn">
              <OrderGuestFields v-model:email="guestEmail" v-model:secret="guestPassword" creating
                :invalid-email="!guestEmailValid" :disabled="submitting" :show-errors="submitAttempted" />
              <p class="uo-note">{{ t('unigift.orders.guestInfo') }}</p>
              <div v-if="guestCaptchaEnabled" class="uo-field uo-captcha"
                :class="captchaProvider === 'image' ? 'uo-captcha--image' : 'uo-captcha--turnstile'"
                role="group" :aria-label="t('auth.common.captchaLabel')">
                <span class="uo-captcha__label">{{ t('auth.common.captchaLabel') }}</span>
                <ImageCaptcha v-if="captchaProvider === 'image'" class="uo-captcha__image" ref="guestImageCaptchaRef" v-model="guestCaptchaPayload"
                  :disabled="submitting" @config-stale="handleGuestCaptchaConfigStale" />
                <TurnstileCaptcha v-else-if="captchaProvider === 'turnstile'" class="uo-captcha__turnstile" ref="guestTurnstileRef"
                  v-model="guestTurnstileToken" :site-key="guestTurnstileSiteKey" />
              </div>
            </template>
          </section>
          <CheckoutManualForm v-if="!mustSignIn && manualFormProducts.length" class="uo-panel uo-manual"
            :manual-form-products="manualFormProducts" v-model="manualFormData" :submit-attempted="submitAttempted"
            :get-manual-field-label="getManualFieldLabel" :get-manual-field-placeholder="getManualFieldPlaceholder"
            :manual-field-error="manualFieldError" />
          <details v-if="!isResellerTenant && !mustSignIn" class="uo-panel uo-coupon">
            <summary class="uo-line">
              <span class="uo-actions"><Tag aria-hidden="true" :size="17" />{{ t('checkout.couponTitle') }}</span>
              <span v-if="couponCode.trim()" class="uo-coupon-code">{{ couponCode }}</span><ChevronDown aria-hidden="true" :size="16" />
            </summary>
            <input v-model="couponCode" class="uo-input" :placeholder="t('checkout.couponPlaceholder')"
              :aria-label="t('checkout.couponTitle')" :disabled="submitting" autocomplete="off" />
          </details>
          <section v-if="!mustSignIn" class="uo-panel uo-stack">
            <h2>{{ t('checkout.paymentMethod') }}</h2>
            <OrderWallet v-if="showBalanceOption" v-model="useBalance" :loading="walletLoading" :wallet-only="walletOnlyPayment"
              :wallet-balance="formatPrice(walletBalance, previewCurrency)" :wallet-paid="expectedWalletPaidDisplay"
              :online-paid="expectedOnlinePayDisplay" :insufficient="expectedOnlinePayCents > 0" />
            <p v-if="!requiresOnlineChannel" class="uo-note">{{ t('checkout.walletCoversAll') }}</p>
            <p v-else-if="channelsEmpty" id="checkout-payment-status" class="uo-note" role="status" aria-live="polite">
              {{ previewLoading ? t('common.loading') : t('checkout.noPaymentChannels') }}
            </p>
            <fieldset v-else-if="!walletOnlyPayment" :disabled="submitting">
              <legend class="sr-only">{{ t('checkout.paymentMethod') }}</legend>
              <PaymentChannelSelector ink :channels="paymentChannels" :model-value="selectedChannelId"
                :show-balance-option="showBalanceOption" :is-channel-disabled-for-amount="isChannelDisabledForAmount"
                :channel-amount-limit-hint="channelAmountLimitHint" @update:model-value="chooseChannel" />
            </fieldset>
          </section>
        </template>
      </div>
      <aside class="uo-panel uo-stack uo-summary">
        <h2>{{ t('cart.summaryTitle') }}</h2>
        <p class="uo-line">{{ t('cart.itemsCount') }}<strong>{{ totalItems }}</strong></p>
        <template v-if="!hasMissingPrice">
          <p class="uo-line">{{ t('checkout.previewOriginal') }}<strong>{{ formatSale(previewOriginal, previewCurrency) }}</strong></p>
          <template v-if="!isResellerTenant">
            <p v-if="hasPositiveAmount(previewCoupon)" class="uo-line">{{ t('checkout.previewCoupon') }}<strong>{{ formatDiscountPrice(previewCoupon, previewCurrency) }}</strong></p>
            <p v-if="hasPositiveAmount(previewPromotion)" class="uo-line">{{ t('checkout.previewPromotion') }}<strong>{{ formatDiscountPrice(previewPromotion, previewCurrency) }}</strong></p>
            <p v-if="hasPositiveAmount(previewWholesale)" class="uo-line">{{ t('checkout.previewWholesale') }}<strong>{{ formatDiscountPrice(previewWholesale, previewCurrency) }}</strong></p>
            <p v-if="hasPositiveAmount(previewMemberDiscount)" class="uo-line">{{ t('checkout.previewMemberDiscount') }}<strong>{{ formatDiscountPrice(previewMemberDiscount, previewCurrency) }}</strong></p>
          </template>
          <p class="uo-line uo-total" aria-live="polite">{{ t('checkout.previewTotal') }}<strong>{{ formatSale(previewTotal, previewCurrency) }}</strong></p>
        </template>
        <template v-if="!showFields">
          <p class="uo-warning" role="status">{{ unavailableReason }}</p>
          <RouterLink :to="back" class="ug-button">{{ t('unigift.orders.changeItems') }}</RouterLink>
        </template>
        <template v-else-if="!mustSignIn">
          <p v-if="previewLoading || couponRefreshing" class="uo-note" role="status">{{ previewStatusText }}</p>
          <p v-else-if="stockChanged" class="uo-warning" role="alert">{{ t('unigift.orders.soldOut') }}</p>
          <p v-else-if="checkoutAlert && (checkoutAlert.level === 'error' || !channelsEmpty)" id="checkout-alert"
            :role="checkoutAlert.level === 'error' ? 'alert' : 'status'"
            :aria-live="checkoutAlert.level === 'error' ? 'assertive' : 'polite'" aria-atomic="true"
            :class="checkoutAlert.level === 'error' ? 'uo-error uo-alert' : 'uo-warning uo-alert'">{{ checkoutAlert.message }}</p>
          <RouterLink v-if="stockChanged" :to="back" class="ug-button ug-button--quiet">{{ t('unigift.orders.changeItems') }}</RouterLink>
          <button class="ug-button" type="button" :disabled="submitDisabled" @click="handleSubmit" :aria-describedby="alertId">
            {{ submitting ? t('checkout.submitting') : t('checkout.submitButton') }}
          </button>
        </template>
      </aside>
    </div>
  </OrderPage>
</template>

<style scoped>
.uo-product-name,
.uo-alert,
.uo-coupon-code {
  overflow-wrap: anywhere;
  word-break: break-word;
}
.uo-coupon-code {
  min-width: 0;
  max-width: 100%;
  text-align: right;
}
</style>
