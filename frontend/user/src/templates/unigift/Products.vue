<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Check, PackageOpen, Search, SearchX, WifiOff, X } from 'lucide-vue-next'
import { useProductList } from '../../composables/useProductList'
import { useLocalized } from '../../composables/useProduct'
import { usePageSeo } from '../../composables/usePageSeo'
import { useAppStore } from '../../stores/app'
import { shareArt } from './cardActions'
import { buildCategoryPath } from '../../utils/category'
import PaginationNav from '../../components/PaginationNav.vue'
import ProductGrid from './components/ProductGrid.vue'
import { useWatchedCatalog } from './useStockWatch'
import { catalogPage } from './catalogPage'
import { matchingFaces, productKeyword } from './storefront'
import { appleFace, offerState } from './catalog'

const { t } = useI18n()
const route = useRoute()
const app = useAppStore()
const router = useRouter()
const { getLocalizedText, siteCurrency } = useLocalized()
const {
  products, loading, loadFailed, loadProducts, initialize, cleanup, currentPage, totalPages, changePage, total,
  categories, categoryMap, selectedCategory, selectCategory, searchQuery, clearSearch, onSearch,
} = useProductList({ pageSize: 24, homeRouteName: 'products', searchTerm: productKeyword, parallelCategories: true })
useWatchedCatalog(products)
const category = computed(() => selectedCategory.value ? categoryMap.value.get(selectedCategory.value) : null)
const pageName = computed(() => getLocalizedText(category.value?.name) || t('unigift.all'))
const unavailable = computed(() => route.name === 'category-products' && !categories.value.some(c => c.slug === route.params.slug))
const inStock = computed(() => route.query.in_stock === '1')
const narrowed = computed(() => Boolean(inStock.value || searchQuery.value.trim() || selectedCategory.value))
const paged = computed(() => totalPages.value > 1)
const matches = computed(() => paged.value ? products.value : matchingFaces(products.value, searchQuery.value, total.value))
const showStockFilter = computed(() => loading.value || paged.value || inStock.value ||
  matches.value.some(item => offerState(item, siteCurrency.value) === 'ready'))
const visible = computed(() => catalogPage(matches.value, siteCurrency.value, inStock.value))
const noStock = computed(() => inStock.value && products.value.length > 0 && !visible.value.length)
const allPending = computed(() => !paged.value && matches.value.length > 0 && !narrowed.value &&
  matches.value.every(item => appleFace(item) && offerState(item, siteCurrency.value) === 'pending'))
const input = ref<HTMLInputElement>()
const filters = ref<HTMLElement>()
const counts = computed(() => {
  const key = inStock.value ? (paged.value ? 'pageFiltered' : 'filtered') : (paged.value ? 'pageCount' : 'count')
  return t('unigift.catalog.' + key, { visible: visible.value.length, total: paged.value ? total.value : matches.value.length })
})

function toggleStock() {
  const query = { ...route.query }
  if (inStock.value) delete query.in_stock
  else query.in_stock = '1'
  void router.replace({ query })
}
function reset() {
  const query = { ...route.query }
  delete query.in_stock
  delete query.q
  delete query.page
  void router.replace({ name: 'products', query })
}
function clearInput(event: KeyboardEvent | MouseEvent) {
  if (event instanceof KeyboardEvent && event.isComposing) return
  clearSearch()
  input.value?.focus()
}
watch([filters, selectedCategory], () => {
  const rail = filters.value
  const button = rail?.querySelector<HTMLElement>('[aria-pressed=true]')
  if (!rail || !button || rail.scrollWidth <= rail.clientWidth) return
  const edge = rail.getBoundingClientRect()
  const active = button.getBoundingClientRect()
  if (active.left < edge.left || active.right > edge.right) rail.scrollLeft += active.left - edge.left - 4
}, { flush: 'post' })
usePageSeo({
  title: () => pageName.value,
  canonicalPath: () => route.path,
  image: () => shareArt(app.config?.brand?.site_name, '', app.config?.seo?.default_og_image || app.config?.brand?.site_logo || ''),
  noindex: () => Boolean(searchQuery.value || inStock.value || unavailable.value),
})
onMounted(initialize)
onUnmounted(cleanup)
</script>

<template>
  <div class="ug-wrap ug-products" :aria-busy="loading">
    <div class="ug-shelf-head">
      <h1 :title="pageName">{{ pageName }}</h1>
      <form role="search" @submit.prevent="onSearch">
        <Search :size="19" aria-hidden="true" />
        <input ref="input" v-model="searchQuery" type="text" inputmode="search" enterkeyhint="search" maxlength="128" autocomplete="off"
          :aria-label="t('unigift.catalog.search')" :placeholder="t('unigift.catalog.search')" @keydown.esc="clearInput" />
        <button v-if="searchQuery" class="ug-icon" type="button" :aria-label="t('unigift.catalog.clearSearch')" @click="clearInput"><X /></button>
      </form>
    </div>
    <div v-if="categories.length > 1 || selectedCategory" ref="filters" class="ug-filters" role="group" :aria-label="t('unigift.catalog.category')">
      <button type="button" :aria-pressed="!selectedCategory" @click="selectCategory(null)">{{ t('unigift.all') }}</button>
      <button v-for="item in categories" :key="item.id" type="button" :aria-pressed="selectedCategory === item.id"
        :title="buildCategoryPath(item, categoryMap, getLocalizedText)" :aria-label="buildCategoryPath(item, categoryMap, getLocalizedText)" @click="selectCategory(item.id)">{{ getLocalizedText(item.name) }}</button>
    </div>
    <div v-if="!unavailable && !loadFailed" class="ug-results-bar">
      <span role="status" aria-atomic="true">{{ loading ? t('common.loading') : counts }}</span>
      <div>
        <button v-if="narrowed" type="button" class="ug-clear-filters" @click="reset">{{ t('unigift.catalog.clear') }}</button>
        <button v-if="showStockFilter" type="button" class="ug-stock-filter" :aria-pressed="inStock" @click="toggleStock">
          <span><Check v-if="inStock" :size="13" :stroke-width="3" aria-hidden="true" /></span>
          {{ t(paged ? 'unigift.catalog.stockPage' : 'unigift.catalog.stock') }}
        </button>
      </div>
    </div>
    <div v-if="loading" class="ug-list-loading" aria-hidden="true"><div v-for="n in 6" :key="n" class="theme-skeleton" /></div>
    <div v-else-if="loadFailed || unavailable" role="alert" class="ug-list-empty">
      <component :is="loadFailed ? WifiOff : SearchX" :size="36" aria-hidden="true" />
      <h2>{{ t(loadFailed ? 'unigift.catalog.loadingFailed' : 'unigift.catalog.invalid') }}</h2>
      <button v-if="loadFailed || !categories.length" type="button" class="ug-button" @click="unavailable ? initialize() : loadProducts()">{{ t('errorBoundary.retry') }}</button>
      <button v-if="unavailable" class="ug-link" type="button" @click="reset">{{ t('unigift.catalog.browse') }}</button>
    </div>
    <template v-else>
      <p v-if="allPending" class="ug-catalog-note">{{ t('unigift.shopV3.checkStock') }}</p>
      <ProductGrid v-if="visible.length" :products="visible" heading="h2" />
      <div v-else class="ug-list-empty" role="status">
        <component :is="noStock || !narrowed ? PackageOpen : SearchX" :size="36" aria-hidden="true" />
        <template v-if="noStock">
          <h2>{{ t(paged ? 'unigift.catalog.noPageStock' : 'unigift.catalog.noStock') }}</h2>
          <p>{{ t(paged ? 'unigift.catalog.pageHint' : 'unigift.catalog.outHint') }}</p>
          <button class="ug-button" type="button" @click="toggleStock">{{ t('unigift.catalog.allStock') }}</button>
        </template>
        <template v-else-if="narrowed">
          <h2>{{ t('unigift.noResult') }}</h2>
          <p>{{ t('unigift.catalog.emptyHint') }}</p>
          <button class="ug-button" type="button" @click="reset">{{ t('unigift.reset') }}</button>
        </template>
        <template v-else>
          <h2>{{ t('unigift.noCards') }}</h2>
          <p>{{ t('unigift.catalog.emptyStore') }}</p>
          <button class="ug-button" type="button" @click="initialize">{{ t('errorBoundary.retry') }}</button>
          <RouterLink class="ug-link" to="/guest/orders">{{ t('navbar.guestOrders') }}</RouterLink>
        </template>
      </div>
      <PaginationNav :current-page="currentPage" :total-pages="totalPages" :loading="loading" compact :scroll-top="false" @change-page="changePage" />
    </template>
  </div>
</template>

<style scoped>
.ug-catalog-note { color: var(--ug-muted); font-size: 14px; line-height: 1.55; margin: 0 0 18px; }
.ug-products { padding-block: clamp(28px, 4.7vw, 66px); }
.ug-shelf-head, .ug-filters, .ug-results-bar, .ug-results-bar > div { display: flex; align-items: center; flex-wrap: wrap; }
.ug-shelf-head, .ug-results-bar { justify-content: space-between; gap: 8px 20px; }
.ug-shelf-head { margin-bottom: 22px; gap: 18px 24px; }
.ug-shelf-head h1 { max-width: 100%; font-size: clamp(31px,3.6vw,48px); font-weight: 660; line-height: 1.18; letter-spacing: -.045em; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ug-shelf-head form { display: flex; align-items: center; gap: 9px; padding: 0 3px 0 15px; background: white; min-height: 46px; border-radius: 15px; color: var(--ug-muted); border: 1px solid #e0e0e5; width: min(100%, 328px); }
.ug-shelf-head input { min-width: 0; flex: 1; height: 40px; color: var(--ug-text); background: transparent; font-size: 16px; }
.ug-shelf-head input::placeholder { color: var(--ug-muted); }
.ug-shelf-head form:focus-within { border-color: var(--ug-accent); box-shadow: 0 0 0 2px var(--ui-focus-ring); }
.ug-products .ug-shelf-head form input:focus-visible { outline: none; }
@media (forced-colors: active) { .ug-shelf-head form:focus-within { outline: 2px solid Highlight; } }
.ug-filters { gap: 8px; flex-wrap: nowrap; overflow: auto hidden; scrollbar-width: thin; padding: 6px; margin: -6px -6px 8px; }
.ug-filters button { flex: 0 0 auto; max-width: min(86%, 19em); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border-radius: 24px; background: #fff; padding: 8px 17px; min-height: 44px; font-size: 14px; font-weight: 535; }
.ug-filters button[aria-pressed=true] { background: var(--ug-text); color: white; }
.ug-results-bar { margin-bottom: 16px; font-size: 14px; color: var(--ug-muted); font-variant-numeric: tabular-nums; }
.ug-results-bar > div { margin-inline-start: auto; gap: 0 18px; justify-content: flex-end; }
.ug-results-bar button { min-height: 44px; }
.ug-clear-filters { color: var(--ug-accent); font-weight: 510; }
.ug-stock-filter { display: inline-flex; align-items: center; gap: 7px; color: var(--ug-text); font-weight: 540; }
.ug-stock-filter > span { display: grid; place-items: center; width: 18px; height: 18px; flex-shrink: 0; border: 1.4px solid #85858e; border-radius: 6px; background: white; }
.ug-stock-filter[aria-pressed=true] > span { background: var(--ug-text); color: white; border-color: transparent; }
.ug-list-loading { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 18px; }
.ug-list-loading > div { aspect-ratio: .8; border-radius: 22px; }
.ug-list-empty { display: grid; gap: 12px; place-items: center; padding: clamp(36px,6vw,76px) 14px; text-align: center; }
.ug-list-empty h2 { font-size: 21px; line-height: 1.35; letter-spacing: -.025em; font-weight: 610; }
.ug-list-empty p, .ug-list-empty > svg { color: var(--ug-muted); }
.ug-list-empty p { max-width: 36ch; font-size: 15px; }
.ug-list-empty .ug-button { margin-top: 8px; }
@media (hover:hover) { .ug-clear-filters:hover { text-decoration: underline; text-underline-offset: 4px; } }
@media (max-width: 1024px) { .ug-list-loading { grid-template-columns: repeat(3,minmax(0,1fr)); } }
@media (max-width: 730px) {
  .ug-shelf-head form { width: 100%; }
  .ug-shelf-head { margin-bottom: 14px; }
  .ug-results-bar { font-size: 13px; margin-bottom: 11px; gap: 0 12px; }
  .ug-results-bar > div { gap: 0 14px; }
  .ug-list-loading { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; }
}
</style>
