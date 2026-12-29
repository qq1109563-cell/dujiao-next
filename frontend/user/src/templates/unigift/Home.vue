<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ChevronRight, CircleHelp, Globe2, Mail, PackageOpen, WifiOff, LayoutGrid, ReceiptText } from 'lucide-vue-next'
import { categoryAPI, productAPI } from '../../api/product'
import type { PublicCategory } from '../../utils/category'
import { storefrontCategories } from './storefront'
import { quickSelection, shareArt } from './cardActions'
import { useUserAuthStore } from '../../stores/userAuth'
import { isTelegramMiniAppEnvironment, isTelegramUrlEnvironment } from '../../utils/telegramMiniApp'
import { useFooterConfig } from '../../composables/useFooterConfig'
import { usePageSeo } from '../../composables/usePageSeo'
import { getFirstImageUrl } from '../../utils/image'
import { resetListScrollSignal, resolveListScrollSignal } from '../../utils/listScrollSignal'
import { appleFace, chooseFace, isAppleGiftCardSlug, sortFamily, supportLink, type Product } from './catalog'
import { useOffer } from './useOffer'
import { useWatchedCatalog } from './useStockWatch'
import CardDeck from './components/CardDeck.vue'
import StockWatch from './components/StockWatch.vue'
import StoreNews from './components/StoreNews.vue'
import FacePicker from './components/FacePicker.vue'
import Questions from './components/Questions.vue'
import ProductGrid from './components/ProductGrid.vue'
import Products from './Products.vue'
import './styles/home.css'

const route = useRoute()
const { t } = useI18n()
const { config, brandSiteName } = useFooterConfig()
const router = useRouter()
const auth = useUserAuthStore()
const { isSoldOut, price, status, pending, siteCurrency, getLocalizedText } = useOffer()
const shop = computed(() => route.name === 'home' && !route.query.q && !route.query.page)
const products = ref<Product[]>([])
const categories = ref<PublicCategory[]>([])
const collections = computed(() => storefrontCategories(categories.value, products.value, total.value)
  .filter(c => getLocalizedText(c.name)))
const stock = useWatchedCatalog(products)
const chosen = ref('')
function selectFace(product: Product) {
  chosen.value = product.slug
  // Keep the denomination with the current history entry, not in the URL
  // or in long-lived storage shared by later shoppers.
  if (window.history.state) {
    try { window.history.replaceState({ ...window.history.state, giftFace: product.slug }, '') } catch { /* embedded views may restrict history */ }
  }
}
const help = ref<InstanceType<typeof Questions>>()
function revisit(hash: string) {
  if (route.hash === hash) void help.value?.reveal(hash)
}
const loading = ref(true)
const failed = ref(false)
const total = ref(0)
const family = computed(() => sortFamily(products.value))
const others = computed(() => products.value.filter(p => !isAppleGiftCardSlug(p.slug)))
const current = computed(() => chooseFace(family.value, chosen.value, siteCurrency.value))
const unavailable = computed(() => current.value && (pending(current.value) || isSoldOut(current.value)))
const quick = computed(() => current.value && quickSelection(current.value, {
  authenticated: auth.isAuthenticated,
  walletOnly: config.value?.wallet_only_payment === true,
  miniApp: isTelegramMiniAppEnvironment() || isTelegramUrlEnvironment(),
  currency: siteCurrency.value,
}))
const opening = ref(false)
async function openCheckout() {
  if (!current.value || !quick.value || opening.value) return
  opening.value = true
  try {
    await router.push({ name: 'product-detail', params: { slug: current.value.slug }, query: quick.value })
  } finally {
    opening.value = false
  }
}
const contact = computed(() => supportLink(config.value))
const guide = [
  { icon: Globe2, hash: '#region', title: 'regionTitle', hint: 'regionShort' },
  { icon: Mail, hash: '#delivery', title: 'delivery', hint: 'deliveryShort' },
  { icon: CircleHelp, hash: '#redeem', title: 'supportTitle', hint: 'supportShort' },
]
let request = 0
async function load() {
  const token = ++request
  if (!shop.value) return
  failed.value = false
  loading.value = true
  categories.value = []
  chosen.value = typeof window.history.state?.giftFace === 'string' ? window.history.state.giftFace : ''
  void categoryAPI.list().then(({ data }) => {
    if (token === request) categories.value = data.data ?? []
  }).catch(() => { /* Category navigation is optional when the product API is available. */ })
  resetListScrollSignal()
  try {
    const { data } = await productAPI.list({ page: 1, page_size: 24 })
    if (token !== request) return
    products.value = data.data ?? []
    total.value = data.pagination?.total ?? products.value.length
    // Do not lose the gift card selector when the store grows beyond one page.
    if (total.value > products.value.length) {
      const cards = await stock.loadFamily().catch(() => [])
      if (token !== request) return
      const known = new Set(products.value.map(item => item.slug))
      products.value = [...products.value, ...cards.filter(item => !known.has(item.slug))]
    }
  } catch {
    if (token === request) failed.value = true
  } finally {
    if (token === request) {
      loading.value = false
      resolveListScrollSignal()
    }
  }
}
watch(shop, load, { immediate: true })
onBeforeUnmount(() => { request++ })
usePageSeo({
  title: () => shop.value && current.value && !others.value.length ? t('unigift.apple') + ' · ' + t('unigift.us') : '',
  canonicalPath: () => route.path,
  image: () => config.value?.seo?.default_og_image || shareArt(brandSiteName.value, '', config.value?.brand?.site_logo || '') || getFirstImageUrl(current.value?.images),
})
</script>

<template>
  <Products v-if="!shop" />
  <div v-else class="ug-landing">
    <div v-if="loading" class="ug-skeleton-hero" role="status">
      <span class="sr-only">{{ t('common.loading') }}</span>
      <div class="ug-wrap ug-hero__inside ug-loading" aria-hidden="true">
        <div class="ug-headline"><i class="theme-skeleton" /><i class="theme-skeleton" /><i class="theme-skeleton" /></div>
        <div class="ug-deck"><i class="theme-skeleton" /></div>
        <div class="ug-selector">
          <i class="theme-skeleton" />
          <div class="ug-loading-faces"><i v-for="n in 5" :key="n" class="theme-skeleton" /></div>
          <i class="theme-skeleton" />
          <i class="theme-skeleton" />
        </div>
      </div>
    </div>
    <div v-else-if="failed || !products.length" class="ug-wrap ug-notice" role="status">
      <component :is="failed ? WifiOff : PackageOpen" :size="42" :stroke-width="1.4" aria-hidden="true" />
      <h1>{{ t(failed ? 'unigift.failed' : 'unigift.noCards') }}</h1>
      <button type="button" class="ug-button" @click="load">{{ t('errorBoundary.retry') }}</button>
      <RouterLink class="ug-link" to="/guest/orders">{{ t('navbar.guestOrders') }}</RouterLink>
    </div>
    <template v-else>
      <section v-if="current" class="ug-hero" aria-labelledby="ug-headline">
        <div class="ug-wrap ug-hero__inside">
          <div class="ug-headline">
            <p class="ug-markets"><Globe2 :size="16" :stroke-width="1.8" aria-hidden="true" />{{ t('unigift.us') }}<i />{{ t('unigift.digital') }}</p>
            <h1 id="ug-headline">{{ t('unigift.apple') }}</h1>
            <p class="ug-subhead">{{ t('unigift.tagline') }} <RouterLink :to="{ hash: '#region' }" class="ug-link" @click="revisit('#region')">{{ t('unigift.hint') }}<ChevronRight :size="15" /></RouterLink></p>
          </div>
          <CardDeck :items="family" :current="current" @select="selectFace" />
          <div class="ug-selector">
            <div class="ug-selector__label">
              <h2>{{ t('unigift.face') }}</h2><span>{{ t('unigift.usd') }}</span>
            </div>
            <FacePicker :products="family" :selected="current.slug" :emphasize-availability="true" @select="selectFace" />
            <div class="ug-offer">
              <div class="ug-result" aria-live="polite" aria-atomic="true">
                <span class="sr-only">{{ t('unigift.amount', { n: appleFace(current) }) }}</span>
                <div v-if="!pending(current)" class="ug-sale">{{ t('unigift.price') }} <strong>{{ price(current) }}</strong></div>
                <span class="ug-availability" :class="{ 'ug-instock': !unavailable }">{{ t(status(current)) }}</span>
              </div>
              <a v-if="contact && !quick" class="ug-subaction" :href="contact" target="_blank" rel="noopener noreferrer">{{ t('unigift.contact') }}<ChevronRight :size="16" aria-hidden="true" /></a>
            </div>
            <div class="ug-next">
              <StockWatch v-if="unavailable" :slug="current.slug" :prominent="true" />
              <button v-else-if="quick" type="button" class="ug-button ug-instant" :disabled="opening" :aria-busy="opening"
                :aria-label="t('unigift.shopV3.quickLabel', { amount: appleFace(current) })" @click="openCheckout">
                {{ t(opening ? 'common.loading' : 'unigift.shopV3.buyOne') }}
              </button>
              <RouterLink :class="quick || unavailable ? 'ug-subaction' : 'ug-button'"
                :to="{ name: 'product-detail', params: { slug: current.slug } }">
                {{ t(quick || unavailable ? 'unigift.details' : 'unigift.choose') }}
                <ChevronRight v-if="quick || unavailable" :size="16" aria-hidden="true" />
              </RouterLink>
            </div>
          </div>
        </div>
      </section>
      <nav v-if="collections.length > 1" class="ug-wrap ug-collections" :aria-label="t('unigift.catalog.category')">
        <RouterLink to="/products"><LayoutGrid :size="16" />{{ t('unigift.all') }}</RouterLink>
        <RouterLink v-for="c in collections" :key="c.id" :to="{ name: 'category-products', params: { slug: c.slug } }">
          <span>{{ getLocalizedText(c.name) }}</span>
        </RouterLink>
      </nav>
      <StoreNews />
      <div class="ug-wrap">
        <section v-if="others.length || total > products.length" class="ug-more">
          <div><component :is="current ? 'h2' : 'h1'">{{ t(current ? 'unigift.more' : 'unigift.store.shop') }}</component>
            <RouterLink class="ug-link" to="/products">{{ t('unigift.all') }} <ChevronRight :size="16" /></RouterLink>
          </div>
          <ProductGrid v-if="others.length" :products="others.slice(0, current ? 4 : 8)" />
        </section>
        <nav v-if="current" class="ug-guide" :aria-label="t('unigift.faq')">
          <RouterLink v-for="link in guide" :key="link.hash" :to="{ hash: link.hash }" @click="revisit(link.hash)">
            <component :is="link.icon" :size="27" :stroke-width="1.55" aria-hidden="true" />
            <div><strong>{{ t('unigift.' + link.title) }}</strong><span>{{ t('unigift.' + link.hint) }}</span></div>
            <ChevronRight :size="17" aria-hidden="true" />
          </RouterLink>
        </nav>
        <nav v-else class="ug-guide ug-guide--generic" :aria-label="t('unigift.faq')">
          <RouterLink to="/guest/orders"><ReceiptText /><strong>{{ t('navbar.guestOrders') }}</strong><ChevronRight /></RouterLink>
          <RouterLink to="/about"><CircleHelp /><strong>{{ t('unigift.faq') }}</strong><ChevronRight /></RouterLink>
        </nav>
        <Questions ref="help" :generic="!current" />
        <p v-if="current" class="ug-disclaimer">{{ t('unigift.store.disclaimer') }}</p>
      </div>
    </template>
  </div>
</template>
