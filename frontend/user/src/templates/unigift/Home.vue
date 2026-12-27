<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ArrowRight, ChevronRight, CircleHelp, Globe2, Mail, MapPin } from 'lucide-vue-next'
import { productAPI } from '../../api/product'
import { useFooterConfig } from '../../composables/useFooterConfig'
import { usePageSeo } from '../../composables/usePageSeo'
import { getFirstImageUrl } from '../../utils/image'
import { resetListScrollSignal, resolveListScrollSignal } from '../../utils/listScrollSignal'
import { appleFace, chooseFace, loadAppleFamily, sortFamily, supportLink, type Product } from './catalog'
import { useOffer } from './useOffer'
import { useWatchedCatalog } from './useStockWatch'
import GiftArt from './components/GiftArt.vue'
import StockWatch from './components/StockWatch.vue'
import StoreNews from './components/StoreNews.vue'
import FacePicker from './components/FacePicker.vue'
import Questions from './components/Questions.vue'
import ProductGrid from './components/ProductGrid.vue'
import Products from './Products.vue'
import './styles/home.css'

const route = useRoute()
const { t } = useI18n()
const { config } = useFooterConfig()
const { isSoldOut, price, status, pending, siteCurrency } = useOffer()
const shop = computed(() => route.name === 'home' && !route.query.q && !route.query.page)
const products = ref<Product[]>([])
useWatchedCatalog(products)
const chosen = ref('')
const help = ref<InstanceType<typeof Questions>>()
function revisit(hash: string) {
  if (route.hash === hash) void help.value?.reveal(hash)
}
const loading = ref(true)
const failed = ref(false)
const total = ref(0)
const family = computed(() => sortFamily(products.value))
const others = computed(() => products.value.filter(p => !appleFace(p)))
const current = computed(() => chooseFace(family.value, chosen.value, siteCurrency.value))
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
  resetListScrollSignal()
  try {
    const { data } = await productAPI.list({ page: 1, page_size: 24 })
    if (token !== request) return
    products.value = data.data ?? []
    total.value = data.pagination?.total ?? products.value.length
    // Do not lose the gift card selector when the store grows beyond one page.
    if (total.value > products.value.length) {
      const cards = await loadAppleFamily().catch(() => [])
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
  title: () => shop.value && current.value ? t('unigift.apple') + ' · ' + t('unigift.us') : '',
  canonicalPath: () => route.path,
  image: () => getFirstImageUrl(current.value?.images),
})
</script>

<template>
  <Products v-if="!shop" />
  <div v-else class="ug-landing">
    <div v-if="loading" class="ug-wrap ug-loading theme-skeleton" role="status"><span class="sr-only">{{ t('common.loading') }}</span></div>
    <div v-else-if="failed || !products.length" class="ug-wrap ug-notice" role="status">
      <h1>{{ t(failed ? 'unigift.failed' : 'unigift.noCards') }}</h1>
      <button type="button" class="ug-button" @click="load">{{ t('errorBoundary.retry') }}</button>
    </div>
    <template v-else-if="current">
      <section class="ug-hero" aria-labelledby="ug-headline">
        <div class="ug-wrap ug-hero__inside">
          <div class="ug-headline">
            <p class="ug-markets"><MapPin :size="16" :stroke-width="1.8" aria-hidden="true" />{{ t('unigift.us') }}<i />{{ t('unigift.digital') }}</p>
            <h1 id="ug-headline">{{ t('unigift.apple') }}</h1>
            <p class="ug-subhead">{{ t('unigift.tagline') }} <RouterLink :to="{ hash: '#region' }" class="ug-link" @click="revisit('#region')">{{ t('unigift.hint') }}<ChevronRight :size="15" /></RouterLink></p>
          </div>
          <GiftArt :product="current" stacked />
          <div class="ug-selector">
            <div class="ug-selector__label">
              <h2>{{ t('unigift.face') }}</h2><span>{{ t('unigift.usd') }}</span>
            </div>
            <FacePicker :products="family" :selected="current.slug" @select="chosen = $event.slug" />
            <div class="ug-result" aria-live="polite" aria-atomic="true">
              <span class="sr-only">{{ t('unigift.amount', { n: appleFace(current) }) }}</span>
              <div v-if="!pending(current)" class="ug-sale">{{ t('unigift.price') }} <strong>{{ price(current) }}</strong></div>
              <span class="ug-availability" :class="{ 'ug-instock': !pending(current) && !isSoldOut(current) }">{{ t(status(current)) }}</span>
              <StockWatch v-if="pending(current) || isSoldOut(current)" :slug="current.slug" />
            </div>
            <div class="ug-next">
              <RouterLink class="ug-button" :to="{ name: 'product-detail', params: { slug: current.slug } }">
                {{ t(pending(current) || isSoldOut(current) ? 'unigift.details' : 'unigift.choose') }}<ArrowRight :size="18" :stroke-width="1.75" />
              </RouterLink>
              <a v-if="contact" class="ug-subaction" :href="contact" target="_blank" rel="noopener noreferrer">{{ t('unigift.contact') }}<ChevronRight :size="16" /></a>
            </div>
          </div>
        </div>
      </section>
      <StoreNews />
      <div class="ug-wrap">
        <nav class="ug-guide" :aria-label="t('unigift.faq')">
          <RouterLink v-for="link in guide" :key="link.hash" :to="{ hash: link.hash }" @click="revisit(link.hash)">
            <component :is="link.icon" :size="27" :stroke-width="1.55" aria-hidden="true" />
            <div><strong>{{ t('unigift.' + link.title) }}</strong><span>{{ t('unigift.' + link.hint) }}</span></div>
            <ChevronRight :size="17" aria-hidden="true" />
          </RouterLink>
        </nav>
        <section v-if="others.length || total > products.length" class="ug-more">
          <div><h2>{{ t('unigift.more') }}</h2><RouterLink class="ug-link" to="/products">{{ t('unigift.all') }} <ChevronRight :size="16" /></RouterLink></div>
          <ProductGrid :products="others.slice(0, 4)" />
        </section>
        <Questions ref="help" />
      </div>
    </template>
    <template v-else><Products /><StoreNews /></template>
  </div>
</template>
