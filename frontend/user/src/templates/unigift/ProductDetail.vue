<template>
  <div class="ug-detail ug-wrap" :aria-busy="loading">
    <RouterLink :to="backToListTo" class="ug-detail__back">
      <ChevronLeft :size="16" aria-hidden="true" />{{ t('productDetail.backToProducts') }}
    </RouterLink>
    <div v-if="loading" class="ug-detail__layout ug-detail__loading" role="status">
      <span class="sr-only">{{ t('common.loading') }}</span>
      <div class="theme-skeleton" />
      <div aria-hidden="true"><span v-for="n in 4" :key="n" class="theme-skeleton" /></div>
    </div>
    <div v-else-if="!product" class="ug-detail__missing">
      <h1>{{ t('productDetail.notFound') }}</h1>
      <button type="button" class="ug-button" @click="loadProduct">{{ t('errorBoundary.retry') }}</button>
    </div>
    <template v-else>
      <div class="ug-detail__layout">
        <div class="ug-detail__media">
          <GiftArt v-if="face !== null && (!currentImage || currentImage === images[0])" :key="product.slug" :product="product" :face="face" />
          <figure v-else class="ug-detail__image">
            <img v-if="currentImage && !failedImages.has(currentImage)" :src="currentImage" :alt="title"
              fetchpriority="high" @error="failedImages.add(currentImage)" />
            <ImageOff v-else :size="48" :stroke-width="1.4" aria-hidden="true" />
          </figure>
          <div v-if="images.length > 1" class="ug-detail__gallery" role="group" :aria-label="t('unigift.detail.gallery')">
            <button v-for="(image, idx) in images" :key="image" type="button" :aria-pressed="currentImage === image"
              :aria-label="t('unigift.detail.image', { number: idx + 1 })" @click="currentImage = image">
              <img v-if="!failedImages.has(image)" :src="image" alt="" loading="lazy" @error="failedImages.add(image)" />
              <ImageOff v-else :size="18" aria-hidden="true" />
            </button>
          </div>
        </div>

        <section class="ug-detail__selection" aria-labelledby="ug-detail-title">
          <h1 id="ug-detail-title">{{ title }}</h1>
          <p v-if="face !== null" class="ug-detail__region">
            <Globe2 :size="17" aria-hidden="true" />{{ t('unigift.detail.region') }}
          </p>
          <p v-else-if="description" class="ug-detail__description">{{ description }}</p>
          <div v-if="face !== null" ref="faceChoices" class="ug-detail__choices" tabindex="-1">
            <div class="ug-detail__line">
              <h2 v-if="showPicker">{{ t('unigift.detail.faceLabel') }}</h2>
              <span class="ug-detail__face">{{ t('unigift.detail.faceValue', { amount: face }) }}</span>
            </div>
            <FacePicker v-if="showPicker" :products="family" :selected="product.slug" @select="chooseFace" />
          </div>
          <fieldset v-if="activeSkus.length > 1" class="ug-detail__options">
            <legend>{{ t('unigift.detail.variant') }}</legend>
            <button v-for="(sku, index) in activeSkus" :key="sku.id" type="button"
              :disabled="skuSoldOut(sku) || hideSku(sku)" :aria-pressed="normalizeSkuId(sku.id) === selectedSkuId"
              @click="selectedSkuId = normalizeSkuId(sku.id)">
              <span>{{ skuName(sku, index) }}</span>
              <span v-if="hideSku(sku)">{{ t('unigift.detail.upcoming') }}</span>
              <span v-else-if="skuSoldOut(sku)">{{ t('quickBuy.soldOut') }}</span>
              <span v-else>{{ formatSale(sku.price_amount, siteCurrency) }}</span>
            </button>
          </fieldset>
          <p v-else-if="loneVariant" class="ug-detail__description">{{ loneVariant }}</p>

          <div v-if="available" class="ug-detail__line ug-detail__quantity">
            <div>
              <label for="ug-detail-quantity">{{ t('productDetail.quantity') }}</label>
              <small v-if="amountLimit">{{ amountLimit }}</small>
            </div>
            <div class="ug-detail__stepper">
              <button type="button" :aria-label="t('unigift.detail.reduce')" :disabled="quantity <= quantityEffectiveMin" @click="quantity--">
                <Minus :size="16" aria-hidden="true" />
              </button>
              <input id="ug-detail-quantity" type="text" inputmode="numeric" autocomplete="off" :value="quantity"
                @change="updateQuantity" @keydown.enter.prevent="($event.target as HTMLInputElement).blur()" />
              <button type="button" :aria-label="t('unigift.detail.increase')"
                :disabled="quantityEffectiveLimit !== null && quantity >= quantityEffectiveLimit" @click="quantity++">
                <Plus :size="16" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div v-if="available && (selectedSkuWholesaleRules.length || hasPromotionRules(product))" class="ug-detail__offers">
            <p v-for="tier in selectedSkuWholesaleRules" :key="tier.min_quantity">{{ formatWholesaleTier(tier) }}</p>
            <p v-for="rule in getPromotionRules(product)" :key="rule.id">{{ formatPromotionRule(rule) }}</p>
          </div>
          <div class="ug-detail__facts">
            <span v-if="available && selectedSku"><CircleCheck :size="16" aria-hidden="true" />{{ skuStockText(selectedSku) }}</span>
            <span>{{ getPurchaseTypeLabel(product.purchase_type) }}</span>
            <span>{{ getFulfillmentTypeLabel(product.fulfillment_type) }}</span>
          </div>
          <StockWatch v-if="face && offerState(product, siteCurrency) !== 'ready'" :slug="product.slug" />

          <div ref="actions" class="ug-detail__actions">
            <p v-if="warning" role="alert" class="ug-detail__warning">{{ warning }}</p>
            <div v-if="available" class="ug-detail__amount" aria-live="polite" aria-atomic="true">
              <small>{{ priceLabel }}</small>
              <strong>{{ subtotal }}</strong>
              <span v-if="quantity > 1">{{ formatSale(price.final, siteCurrency) }} × {{ quantity }}</span>
              <s v-else-if="price.original != null">{{ formatSale(price.original, siteCurrency) }}</s>
            </div>
            <strong v-else-if="!allVariantsUnavailable" class="ug-detail__availability" role="status">{{ unavailableText }}</strong>
            <div v-if="available" class="ug-detail__controls">
              <button v-if="requiresLogin" class="ug-button" type="button" @click="goLogin">{{ t('productDetail.loginToBuy') }}</button>
              <template v-else>
                <button type="button" class="ug-button ug-button--quiet ug-detail__cart" :aria-label="t('productDetail.addToCart')" @click="addToCart">
                  <ShoppingBag :size="18" aria-hidden="true" /><span>{{ t('productDetail.addToCart') }}</span>
                </button>
                <button class="ug-button" type="button" @click="buyNow">{{ t('productDetail.buyNow') }}</button>
              </template>
            </div>
            <div v-else class="ug-detail__controls">
              <button v-if="hasAlternative" type="button" class="ug-button" @click="revealFaces">{{ t('unigift.detail.chooseOther') }}</button>
              <a v-else-if="support" class="ug-button" :href="support" target="_blank" rel="noopener noreferrer">{{ t('unigift.detail.contact') }}</a>
              <RouterLink v-else class="ug-button" to="/about">{{ t('unigift.detail.help') }}</RouterLink>
            </div>
          </div>

          <div v-if="canShareAffiliateLink" class="ug-detail__affiliate">
            <button type="button" @click="copyAffiliateLink"><Link2 :size="16" aria-hidden="true" />{{ t('productDetail.copyAffiliateLink') }}</button>
            <small v-if="affiliateRateHint">{{ affiliateRateHint }}</small>
          </div>
        </section>
      </div>

      <div :key="product.slug" class="ug-detail__help">
        <template v-if="face !== null">
          <details>
            <summary>{{ t('unigift.detail.regionHelp') }}<ChevronDown :size="19" aria-hidden="true" /></summary>
            <p>{{ t('unigift.detail.regionGuide') }}</p>
          </details>
          <details>
            <summary>{{ t('unigift.detail.orderHelp') }}<ChevronDown :size="19" aria-hidden="true" /></summary>
            <p>{{ t('unigift.detail.orderGuide') }}</p>
            <RouterLink v-if="product.purchase_type === 'guest'" to="/guest/orders">{{ t('navbar.guestOrders') }}</RouterLink>
            <RouterLink to="/about">{{ t('unigift.detail.help') }}</RouterLink>
          </details>
          <details>
            <summary>{{ t('unigift.detail.redeemHelp') }}<ChevronDown :size="19" aria-hidden="true" /></summary>
            <p>{{ t('unigift.detail.redeemGuide') }}</p>
          </details>
        </template>
        <details v-if="body" :open="face === null">
          <summary>{{ t('productDetail.details') }}<ChevronDown :size="19" aria-hidden="true" /></summary>
          <div v-html="body" class="ug-detail__content prose max-w-none" />
        </details>
        <details v-if="relatedPosts.length">
          <summary>{{ t('productDetail.relatedPosts') }}<ChevronDown :size="19" aria-hidden="true" /></summary>
          <RouterLink v-for="post in relatedPosts" :key="post.slug" class="ug-detail__article" :to="{ name: 'blog-detail', params: { slug: post.slug } }">
            <span>{{ getLocalizedText(post.title) }}</span><time>{{ formatRelatedPostDate(post.published_at) }}</time>
          </RouterLink>
        </details>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import {
  ChevronDown, ChevronLeft, CircleCheck, Globe2, ImageOff, Link2, Minus, Plus, ShoppingBag,
} from 'lucide-vue-next'
import { useAppStore } from '../../stores/app'
import { useProductDetail } from '../../composables/useProductDetail'
import { processHtmlForDisplay } from '../../utils/content'
import { isDetailPriceHidden, resolveDetailPrice } from '../../utils/detailPrice'
import { amountToCents, centsToAmount } from '../../utils/money'
import { formatSkuSpecValues } from '../../utils/sku'
import { appleFace, formatSale, hidePrice, loadAppleFamily, offerState, supportLink, type Product } from './catalog'
import FacePicker from './components/FacePicker.vue'
import GiftArt from './components/GiftArt.vue'
import StockWatch from './components/StockWatch.vue'
import { useWatchedCatalog } from './useStockWatch'
import './styles/detail.css'

const { t, locale } = useI18n()
const appStore = useAppStore()
const route = useRoute()
const router = useRouter()
const {
  getLocalizedText, siteCurrency, getPurchaseTypeLabel, getFulfillmentTypeLabel,
  hasPromotionPrice, getPromotionPriceAmount, getPromotionSaveAmount,
  hasSkuPromotionPrice, getSkuPromotionSaveAmount, hasPromotionRules, getPromotionRules,
  formatPromotionRule, formatWholesaleTier, formatRelatedPostDate, normalizeSkuId,
  loading, product, relatedPosts, currentImage, selectedSkuId, quantity, purchaseWarning,
  activeSkus, selectedSku, selectedSkuMemberPrice, hasMemberPrice,
  hasSelectedSkuWholesalePrice, selectedSkuWholesaleFinalIsMember, selectedSkuWholesaleFinalPrice,
  selectedSkuWholesaleRules, selectedSkuPromotionPrice, selectedSkuPromotionFinalIsMember,
  selectedSkuPromotionFinalPrice, isSkuPurchasable, skuStockText,
  quantityEffectiveLimit, quantityEffectiveMin, handleQuantityInput,
  requiresLogin, canPurchase, cannotPurchaseReason, priceHidden, images, backToListTo,
  addToCart, buyNow, goLogin, loadProduct, canShareAffiliateLink, copyAffiliateLink, affiliateRateHint,
} = useProductDetail({ hidePrice })

const title = computed(() => getLocalizedText(product.value?.title))
const description = computed(() => getLocalizedText(product.value?.description))
const body = computed(() => processHtmlForDisplay(getLocalizedText(product.value?.content)))
const face = computed(() => product.value ? appleFace(product.value) : null)
const support = computed(() => supportLink(appStore.config))
const failedImages = ref(new Set<string>())
const family = shallowRef<Product[]>([])
const stock = useWatchedCatalog(family)
// List results do not carry all the detail fields. Re-fetch the current offer
// when its availability changes, without replaying a one-shot buy link.
watch(() => stock.latest, items => {
  const current = product.value
  if (loading.value || !current || route.query.buy !== undefined || route.params.slug !== current.slug) return
  if (!stock.watched.includes(current.slug)) return
  const next = items.find(item => item.id === current.id && item.slug === current.slug)
  if (next && offerState(next, siteCurrency.value) !== offerState(current, siteCurrency.value)) void loadProduct()
})
const faceChoices = ref<HTMLElement>()
const actions = ref<HTMLElement>()
// An error or a long translated subtotal can wrap. Reserve the actual bar height, including the iOS safe area.
watch(actions, (bar, _, cleanup) => {
  const shell = bar?.closest<HTMLElement>('.unigift')
  if (!bar || !shell || typeof ResizeObserver === 'undefined') return
  let update = 0
  const observer = new ResizeObserver(() => {
    if (update) return
    update = requestAnimationFrame(() => {
      update = 0
      const height = bar.offsetHeight + 'px'
      if (shell.style.getPropertyValue('--ug-detail-bar') !== height) shell.style.setProperty('--ug-detail-bar', height)
    })
  })
  observer.observe(bar, { box: 'border-box' })
  cleanup(() => {
    observer.disconnect()
    cancelAnimationFrame(update)
    shell.style.removeProperty('--ug-detail-bar')
  })
})
const showPicker = computed(() => face.value !== null && family.value.length > 1
  && family.value.some(item => item.slug === product.value?.slug))
const hasAlternative = computed(() => showPicker.value && family.value.some(item =>
  item.slug !== product.value.slug && offerState(item, siteCurrency.value) === 'ready',
))

// Fetch the denomination list in parallel with the detail. A catalog outage must not break a valid product URL.
watch(() => appleFace({ slug: String(route.params.slug || '') }) !== null, async (isApple, _, onCleanup) => {
  if (!isApple) return
  let current = true
  onCleanup(() => { current = false })
  try {
    const items = await loadAppleFamily()
    if (current) family.value = items
  } catch {
    if (current) family.value = []
  }
}, { immediate: true })

function chooseFace(item: Product) {
  if (item.slug !== product.value?.slug) {
    void router.push({ name: 'product-detail', params: { slug: item.slug } })
  }
}

function revealFaces() {
  faceChoices.value?.focus({ preventScroll: true })
  faceChoices.value?.scrollIntoView({ block: 'center' })
}

const hideSku = (sku: { price_amount?: string | number }) =>
  isDetailPriceHidden(product.value, sku, siteCurrency.value, hidePrice)
const skuSoldOut = (sku: any) => !sku || sku.is_sold_out || sku.stock_status === 'out_of_stock' || !isSkuPurchasable(sku)
const allVariantsUnavailable = computed(() => activeSkus.value.length > 1 && activeSkus.value.every(
  (sku: any) => skuSoldOut(sku) || hideSku(sku),
))
const skuName = (sku: { spec_values?: unknown }, index: string | number) =>
  formatSkuSpecValues(sku.spec_values, locale.value) || t('unigift.detail.option', { number: Number(index) + 1 })
const loneVariant = computed(() => activeSkus.value.length === 1
  ? formatSkuSpecValues(selectedSku.value?.spec_values, locale.value) : '')
const amountLimit = computed(() => {
  const min = quantityEffectiveMin.value
  const max = Number(product.value?.max_purchase_quantity)
  if (max >= min) return min > 1 ? t('unigift.detail.limitHint', { min, max }) : t('unigift.detail.quantityHint', { count: max })
  return min > 1 ? t('unigift.detail.minimum', { count: min }) : ''
})
function updateQuantity(event: Event) {
  handleQuantityInput(event)
  // Vue won't re-render when the clamped value equals the previous quantity.
  const input = event.target as HTMLInputElement
  input.value = String(quantity.value)
}

const price = computed(() => {
  const sku = selectedSku.value
  const item = product.value
  return resolveDetailPrice({
    skuPrice: sku?.price_amount,
    wholesale: sku && hasSelectedSkuWholesalePrice.value
      ? { final: selectedSkuWholesaleFinalPrice.value, isMember: selectedSkuWholesaleFinalIsMember.value }
      : undefined,
    skuPromotion: sku && hasSkuPromotionPrice(sku)
      ? {
          price: selectedSkuPromotionPrice.value,
          save: getSkuPromotionSaveAmount(sku),
          memberFinal: selectedSkuPromotionFinalIsMember.value ? selectedSkuPromotionFinalPrice.value : undefined,
        }
      : undefined,
    memberPrice: hasMemberPrice.value ? selectedSkuMemberPrice.value : undefined,
    productPrice: item?.price_amount,
    productPromotion: hasPromotionPrice(item)
      ? { price: getPromotionPriceAmount(item), save: getPromotionSaveAmount(item) }
      : undefined,
  })
})
const priceLabel = computed(() => {
  if (quantity.value > 1) return t('unigift.detail.subtotal')
  if (price.value.kind === 'promotion') return t('products.promotionTag')
  if (price.value.kind === 'wholesale') return t('products.wholesaleTag')
  if (price.value.kind === 'member') return t('products.memberPriceTag')
  return t('unigift.detail.sale')
})
const subtotal = computed(() => {
  const cents = amountToCents(price.value.final)
  if (cents === null || !Number.isSafeInteger(cents * quantity.value)) return ''
  return formatSale(centsToAmount(cents * quantity.value), siteCurrency.value)
})
const available = computed(() => canPurchase.value && !skuSoldOut(selectedSku.value) && !!subtotal.value)
const unavailableText = computed(() => {
  if (priceHidden.value || !subtotal.value) return t('unigift.detail.upcoming')
  if (product.value?.is_sold_out || product.value?.stock_status === 'out_of_stock' || skuSoldOut(selectedSku.value)) {
    return t('quickBuy.soldOut')
  }
  return cannotPurchaseReason.value || t('productDetail.stockUnavailable')
})
const warning = computed(() => {
  if (!available.value && purchaseWarning.value === t('productDetail.stockUnavailable')) return ''
  return purchaseWarning.value
})
</script>
