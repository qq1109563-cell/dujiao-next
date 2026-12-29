<template>
  <div class="ug-detail ug-wrap" :aria-busy="loading">
    <div class="ug-detail__toolbar">
      <RouterLink v-slot="{ href, navigate }" :to="backToListTo" custom>
        <a :href="href" class="ug-detail__back" @click="returnToList($event, navigate)">
          <ChevronLeft :size="16" aria-hidden="true" />{{ t('productDetail.backToProducts') }}
        </a>
      </RouterLink>
      <button v-if="!loading && shareUrl" ref="shareButton" type="button" class="ug-detail__share"
        :class="{ 'ug-detail__share--copied': copied }" :aria-busy="copying" @click="copyProductLink">
        <component :is="copied ? Check : Copy" :size="16" aria-hidden="true" />
        <span role="status">{{ t(copied ? 'unigift.detailExtra.copied' : 'unigift.detailExtra.copy') }}</span>
      </button>
    </div>
    <div v-if="manualLink && shareUrl" class="ug-detail__manual-link" @keydown.esc="closeManualLink">
      <label for="ug-share-url">{{ t('unigift.detailExtra.copyManually') }}</label>
      <input id="ug-share-url" ref="linkField" :value="shareUrl" type="url" inputmode="none" dir="ltr" readonly @click="linkField?.select()" />
      <button type="button" class="ug-icon" :aria-label="t('unigift.detailExtra.closeLink')" @click="closeManualLink"><X /></button>
    </div>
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
      <div class="ug-detail__layout" :class="{ 'ug-detail__layout--text': !face && !images.length }">
        <div v-if="face || images.length" class="ug-detail__media">
          <button v-if="face !== null && (!currentImage || currentImage === images[0])" type="button" class="ug-detail__zoom"
            aria-haspopup="dialog" :aria-label="t('unigift.shopV3.enlarge', { amount: face })" @click="openPreview">
            <GiftArt :key="product.slug" :product="product" :face="face" />
            <span><Maximize2 :size="17" aria-hidden="true" /></span>
          </button>
          <figure v-else class="ug-detail__image">
            <img v-if="currentImage && !failedImages.has(currentImage)" :src="currentImage" :alt="title"
              fetchpriority="high" @error="failedImages.add(currentImage)" />
            <ImageOff v-else :size="48" :stroke-width="1.4" aria-hidden="true" />
          </figure>
          <dialog v-if="face" ref="preview" class="ug-art-preview" :aria-label="title" @click.self="preview?.close()" @close="returnFocus">
            <section v-if="previewOpen">
              <header><strong>{{ title }}</strong>
                <button type="button" class="ug-icon" autofocus :aria-label="t('unigift.dismiss')" @click="preview?.close()"><X :size="20" /></button>
              </header>
              <GiftArt :product="product" :face="face" expanded />
            </section>
          </dialog>
          <div v-if="images.length > 1" class="ug-detail__gallery" role="group" :aria-label="t('unigift.detail.gallery')">
            <button v-for="(image, idx) in images" :key="image" type="button" :aria-pressed="currentImage === image"
              :aria-label="t('unigift.detail.image', { number: idx + 1 })" @click="currentImage = image">
              <img v-if="!failedImages.has(image)" :src="image" alt="" loading="lazy" @error="failedImages.add(image)" />
              <ImageOff v-else :size="18" aria-hidden="true" />
            </button>
          </div>
        </div>

        <section class="ug-detail__selection" :class="{ 'ug-detail__selection--keyboard': keyboardOpen }" aria-labelledby="ug-detail-title">
          <h1 id="ug-detail-title">{{ title }}</h1>
          <button v-if="face !== null" type="button" class="ug-detail__region" :title="t('unigift.detailExtra.showRegion')"
            aria-controls="ug-region-help" :aria-expanded="regionOpen" @click="revealRegion">
            <Globe2 :size="17" aria-hidden="true" />{{ t('unigift.detail.region') }}<CircleHelp :size="16" aria-hidden="true" />
            <span class="sr-only">{{ t('unigift.detailExtra.showRegion') }}</span>
          </button>
          <p v-else-if="description" class="ug-detail__description">{{ description }}</p>
          <div v-if="face !== null" ref="faceChoices" class="ug-detail__choices" tabindex="-1">
            <div class="ug-detail__line">
              <h2 v-if="showPicker || loadingFamily">{{ t('unigift.detail.faceLabel') }}</h2>
              <span v-if="showPicker && readyFaces.length && readyFaces.length < family.length" class="ug-detail__face ug-detail__in-stock">
                {{ t(available ? 'unigift.detailExtra.readyFaces' : 'unigift.detailExtra.otherFaces', { count: readyFaces.length }) }}
              </span>
              <span v-else class="ug-detail__face">{{ showPicker || loadingFamily ? t('unigift.usd') : t('unigift.detail.faceValue', { amount: face }) }}</span>
            </div>
            <FacePicker v-if="showPicker" :products="family" :selected="product.slug" @select="chooseFace" />
            <div v-else-if="loadingFamily" class="ug-detail__loading-faces" aria-hidden="true">
              <i v-for="n in 5" :key="n" class="theme-skeleton" />
            </div>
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
              <input id="ug-detail-quantity" type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off" :value="quantity"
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
            <span v-if="available && selectedSku" class="ug-detail__in-stock"><CircleCheck :size="16" aria-hidden="true" />{{ skuStockText(selectedSku) }}</span>
            <span><UserRound :size="16" aria-hidden="true" />{{ getPurchaseTypeLabel(product.purchase_type) }}</span>
            <span><PackageCheck :size="16" aria-hidden="true" />{{ getFulfillmentTypeLabel(product.fulfillment_type) }}</span>
            <StockWatch v-if="face && offerState(product, siteCurrency) !== 'ready'" :slug="product.slug" />
          </div>

          <div ref="actions" class="ug-detail__actions">
            <p v-if="warning" role="alert" class="ug-detail__warning">{{ warning }}</p>
            <div v-if="available" class="ug-detail__amount" aria-live="polite" aria-atomic="true">
              <small><span v-if="face && quantity === 1" class="ug-detail__mobile-selection">{{ t('unigift.detailExtra.current', { amount: 'US$' + face }) }}</span>{{ priceLabel }}</small>
              <strong>{{ subtotal }}</strong>
              <span v-if="quantity > 1">{{ formatSale(price.final, siteCurrency) }} × {{ quantity }}</span>
              <s v-else-if="price.original != null">{{ formatSale(price.original, siteCurrency) }}</s>
            </div>
            <div v-else class="ug-detail__unavailable">
              <small v-if="face" class="ug-detail__mobile-selection">{{ t('unigift.detailExtra.current', { amount: 'US$' + face }) }}</small>
              <strong class="ug-detail__availability" role="status">{{ unavailableText }}</strong>
            </div>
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

      <div v-if="face !== null || body || relatedPosts.length" :key="product.slug" class="ug-detail__help">
        <h2>{{ t('unigift.detailExtra.guide') }}</h2>
        <div>
          <template v-if="face !== null">
            <details id="ug-region-help" ref="regionHelp" :open="regionOpen" @toggle="syncRegionOpen">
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
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useWindowSize } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import {
  Check, ChevronDown, ChevronLeft, CircleCheck, CircleHelp, Copy, Globe2, ImageOff, Link2, Maximize2, Minus, PackageCheck, Plus, ShoppingBag, UserRound, X,
} from 'lucide-vue-next'
import { useAppStore } from '../../stores/app'
import { useProductDetail } from '../../composables/useProductDetail'
import { processHtmlForDisplay } from '../../utils/content'
import { copyText } from '../../utils/clipboard'
import { isDetailPriceHidden, resolveDetailPrice } from '../../utils/detailPrice'
import { amountToCents, centsToAmount } from '../../utils/money'
import { formatSkuSpecValues } from '../../utils/sku'
import { appleFace, formatSale, hidePrice, offerState, safeLink, supportLink, type Product } from './catalog'
import FacePicker from './components/FacePicker.vue'
import { shareArt } from './cardActions'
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
} = useProductDetail({ hidePrice, shareImage: shareArt })

const title = computed(() => getLocalizedText(product.value?.title))
const description = computed(() => getLocalizedText(product.value?.description))
const body = computed(() => processHtmlForDisplay(getLocalizedText(product.value?.content)))
const face = computed(() => product.value ? appleFace(product.value) : null)
const preview = ref<HTMLDialogElement>()
const previewOpen = ref(false)
let previewButton: HTMLElement | null = null
async function openPreview(event: MouseEvent) {
  previewButton = event.currentTarget as HTMLElement
  previewOpen.value = true
  await nextTick()
  if (previewOpen.value) preview.value?.showModal()
}
function returnFocus() {
  if (preview.value?.open) return
  previewOpen.value = false
  if (previewButton?.isConnected) previewButton.focus({ preventScroll: true })
  previewButton = null
}
watch([face, loading], () => {
  preview.value?.close()
  previewOpen.value = false
  previewButton = null
})
const support = computed(() => supportLink(appStore.config))
const failedImages = ref(new Set<string>())
const family = shallowRef<Product[]>([])
const loadingFamily = ref(false)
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
const regionHelp = ref<HTMLDetailsElement>()
const regionOpen = ref(false)
const shareButton = ref<HTMLButtonElement>()
const linkField = ref<HTMLInputElement>()
const copying = ref(false)
const copied = ref(false)
const manualLink = ref(false)
let copyTimer: number | undefined
let copyAttempt = 0
// Resolve a fresh product path so a direct checkout, referral or query is never shared.
const shareUrl = computed(() => {
  const slug = product.value?.slug
  if (!slug || slug !== route.params.slug) return ''
  const site = safeLink(appStore.config?.brand?.site_url)
  const origin = /^https?:/i.test(site) ? new URL(site).origin : window.location.origin
  if (!/^https?:/i.test(origin)) return ''
  return origin + router.resolve({ name: 'product-detail', params: { slug } }).path
})
function resetCopy() {
  copyAttempt++
  window.clearTimeout(copyTimer)
  copying.value = copied.value = manualLink.value = false
}
watch(shareUrl, resetCopy)
onBeforeUnmount(resetCopy)
async function copyProductLink() {
  const url = shareUrl.value
  if (!url || copying.value) return
  resetCopy()
  const attempt = copyAttempt
  copying.value = true
  try {
    // The legacy clipboard API cannot reliably report success in embedded browsers.
    if (!navigator.clipboard?.writeText) throw new Error()
    await copyText(url)
    if (attempt !== copyAttempt) return
    copied.value = true
    copyTimer = window.setTimeout(() => { copied.value = false }, 2200)
  } catch {
    if (attempt !== copyAttempt) return
    manualLink.value = true
    await nextTick()
    linkField.value?.focus()
    linkField.value?.select()
  } finally {
    if (attempt === copyAttempt) copying.value = false
  }
}
function closeManualLink() {
  resetCopy()
  shareButton.value?.focus()
}
function revealRegion() {
  const panel = regionHelp.value
  if (!panel) return
  regionOpen.value = true
  panel.open = true
  panel.querySelector('summary')?.focus({ preventScroll: true })
  panel.scrollIntoView({ block: 'start' })
}
function syncRegionOpen(event: Event) {
  regionOpen.value = (event.currentTarget as HTMLDetailsElement).open
}
// A hardware keyboard or a dismissed keypad can leave the quantity field focused.
// VueUse compensates for pinch zoom when measuring the visual viewport.
const { height: layoutHeight } = useWindowSize()
const { height: visibleHeight } = useWindowSize({ type: 'visual' })
const keyboardOpen = computed(() => layoutHeight.value - visibleHeight.value > 120)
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
const readyFaces = computed(() => family.value.filter(item => offerState(
  item.slug === product.value?.slug ? product.value : item, siteCurrency.value,
) === 'ready'))
const alternative = computed(() => readyFaces.value.find(item => item.slug !== product.value?.slug))
const hasAlternative = computed(() => showPicker.value && !!alternative.value)

// Fetch the denomination list in parallel with the detail. A catalog outage must not break a valid product URL.
watch(() => appleFace({ slug: String(route.params.slug || '') }) !== null, async (isApple, _, onCleanup) => {
  family.value = []
  loadingFamily.value = isApple
  if (!isApple) return
  let current = true
  onCleanup(() => { current = false })
  try {
    const items = await stock.loadFamily()
    if (current) family.value = items
  } catch {
    if (current) family.value = []
  } finally {
    if (current) loadingFamily.value = false
  }
}, { immediate: true })

function returnToList(event: MouseEvent, navigate: (event: MouseEvent) => unknown) {
  // Only go back to a known list entry. Direct links and new tabs use the normal href.
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) return
  const back = window.history.state?.back
  if (typeof back === 'string' && back.startsWith('/') && !back.startsWith('//')) {
    try {
      const resolved = router.resolve(back)
      if (['home', 'products', 'category-products'].includes(String(resolved.name))) {
        event.preventDefault()
        router.back()
        return
      }
    } catch {
      // Fall through to the safe explicit target when the history entry is invalid.
    }
  }
  void navigate(event)
}

let pendingFaceFocus = ''
function chooseFace(item: Product) {
  if (item.slug !== product.value?.slug) {
    pendingFaceFocus = faceChoices.value?.querySelector('button:focus-visible') ? item.slug : ''
    // Changing the denomination is still one visit to this product family.
    void router.replace({ name: 'product-detail', params: { slug: item.slug } })
  }
}

// The loading skeleton replaces the picker. Don't steal focus if the user moved on.
watch(loading, busy => {
  if (busy || !pendingFaceFocus) return
  const slug = pendingFaceFocus
  pendingFaceFocus = ''
  if (slug !== product.value?.slug || document.activeElement !== document.body) return
  const selected = faceChoices.value?.querySelector<HTMLButtonElement>('button[aria-pressed=true]')
  selected?.focus({ preventScroll: true })
  selected?.scrollIntoView({ block: 'nearest' })
}, { flush: 'post' })

function revealFaces() {
  const container = faceChoices.value
  if (!container) return
  const index = family.value.findIndex(row => row.slug === alternative.value?.slug)
  const target = container.querySelectorAll('button')[index] ?? container
  target.focus({ preventScroll: true })
  target.scrollIntoView({ block: 'center' })
}

const hideSku = (sku: { price_amount?: string | number }) =>
  isDetailPriceHidden(product.value, sku, siteCurrency.value, hidePrice)
const skuSoldOut = (sku: any) => !sku || sku.is_sold_out || sku.stock_status === 'out_of_stock' || !isSkuPurchasable(sku)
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
