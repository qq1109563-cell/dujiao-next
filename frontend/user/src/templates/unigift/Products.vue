<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Search, X } from 'lucide-vue-next'
import { useProductList } from '../../composables/useProductList'
import { useLocalized } from '../../composables/useProduct'
import { usePageSeo } from '../../composables/usePageSeo'
import PaginationNav from '../../components/PaginationNav.vue'
import ProductGrid from './components/ProductGrid.vue'
import { useWatchedCatalog } from './useStockWatch'
const { t } = useI18n()
const route = useRoute()
const { getLocalizedText } = useLocalized()
const {
  products, loading, loadFailed, loadProducts, initialize, cleanup, currentPage, totalPages, changePage,
  categories, categoryMap, selectedCategory, selectCategory, searchQuery, clearSearch, onSearch,
} = useProductList({ pageSize: 24, homeRouteName: 'products' })
useWatchedCatalog(products)
const category = computed(() => selectedCategory.value ? categoryMap.value.get(selectedCategory.value) : null)
const pageName = computed(() => getLocalizedText(category.value?.name) || t('unigift.all'))
usePageSeo({ title: () => pageName.value, canonicalPath: () => route.path, noindex: () => Boolean(searchQuery.value) })
onMounted(initialize)
onUnmounted(cleanup)
</script>

<template>
  <div class="ug-wrap ug-products">
    <div class="ug-shelf-head">
      <h1>{{ pageName }}</h1>
      <form role="search" @submit.prevent="onSearch">
        <Search :size="19" />
        <input v-model="searchQuery" type="text" inputmode="search" maxlength="128" :aria-label="t('unigift.search')" :placeholder="t('products.searchPlaceholder')" />
        <button v-if="searchQuery" class="ug-icon" type="button" :aria-label="t('unigift.reset')" @click="clearSearch"><X /></button>
      </form>
    </div>
    <div v-if="categories.length > 1 || selectedCategory" class="ug-filters">
      <button type="button" :aria-pressed="!selectedCategory" @click="selectCategory(null)">{{ t('unigift.all') }}</button>
      <button v-for="item in categories" :key="item.id" type="button" :aria-pressed="selectedCategory === item.id" @click="selectCategory(item.id)">{{ getLocalizedText(item.name) }}</button>
    </div>
    <div v-if="loading" class="ug-list-loading" role="status"><span class="sr-only">{{ t('common.loading') }}</span><div v-for="n in 5" :key="n" class="theme-skeleton" /></div>
    <div v-else-if="loadFailed" role="alert" class="ug-list-empty">
      <p>{{ t('unigift.failed') }}</p>
      <button type="button" class="ug-button" @click="loadProducts">{{ t('errorBoundary.retry') }}</button>
    </div>
    <template v-else-if="products.length">
      <ProductGrid :products="products" />
      <PaginationNav :current-page="currentPage" :total-pages="totalPages" :loading="loading" compact :scroll-top="false" @change-page="changePage" />
    </template>
    <div v-else class="ug-list-empty" role="status">
      <p>{{ t(searchQuery || selectedCategory ? 'unigift.noResult' : 'unigift.noCards') }}</p>
      <button v-if="searchQuery || selectedCategory" type="button" class="ug-button" @click="clearSearch(); selectCategory(null)">{{ t('unigift.reset') }}</button>
      <button v-else class="ug-button" type="button" @click="initialize">{{ t('errorBoundary.retry') }}</button>
    </div>
  </div>
</template>

<style scoped>
.ug-products { padding-block: clamp(32px, 5vw, 72px); }
.ug-shelf-head, .ug-filters { display: flex; justify-content: space-between; gap: 20px; align-items: center; flex-wrap: wrap; margin-bottom: 30px; }
.ug-shelf-head h1 { font-size: clamp(32px,3.7vw,50px); font-weight: 650; line-height: 1.18; letter-spacing: -.045em; }
.ug-shelf-head form { display: flex; align-items: center; gap: 8px; padding: 0 8px 0 16px; background: white; min-height: 46px; border-radius: 16px; color: var(--ug-muted); border: 1px solid var(--ug-line); width: min(100%, 320px); }
.ug-shelf-head input { min-width: 0; flex: 1; height: 40px; color: var(--ug-text); background: transparent; }
.ug-filters { gap: 12px; justify-content: start; }
.ug-filters button { border-radius: 24px; background: #fff; padding: 10px 17px; font-size: 14px; font-weight: 535; }
.ug-filters button[aria-pressed=true] { background: var(--ug-text); color: white; }
.ug-list-loading { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(45%,180px),1fr)); gap: 16px; }
.ug-list-loading > div { aspect-ratio: .8; border-radius: 20px; }
.ug-list-empty { display: grid; gap: 22px; place-items: center; margin-block: 85px; }
@media (max-width: 620px) { .ug-shelf-head form { width: 100%; } }
</style>
