<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ArrowUpRight, ChevronRight, Package, Search, SearchX } from 'lucide-vue-next'
import { productAPI } from '../../../api/product'
import { getFirstImageUrl } from '../../../utils/image'
import { appleFace, type Product } from '../catalog'
import { productKeyword } from '../storefront'
import { useOffer } from '../useOffer'
import GiftArt from './GiftArt.vue'

const props = defineProps<{ initial: string }>()
const emit = defineEmits<{ close: [] }>()
const router = useRouter()
const { t } = useI18n()
const { getLocalizedText, price, status } = useOffer()
const input = ref<HTMLInputElement>()
const results = ref<HTMLUListElement>()
const phrase = ref(props.initial)
const composing = ref(false)
const keyword = computed(() => productKeyword(phrase.value))
const entries = ref<Product[]>([])
const loading = ref(false)
const failed = ref(false)
const retry = ref(0)
const missing = ref(new Set<string>())
const destination = computed(() => ({ path: '/products', query: keyword.value ? { q: keyword.value } : {} }))
function focus() { input.value?.focus() }
defineExpose({ focus })
onMounted(focus)
function find() {
  if (composing.value) return
  emit('close')
  void router.push(destination.value)
}
function dismiss(event: KeyboardEvent) {
  if (event.isComposing || composing.value) return
  event.preventDefault()
  emit('close')
}
function move(event: KeyboardEvent, offset: number) {
  if (event.isComposing) return
  const links = Array.from(results.value?.querySelectorAll('a') ?? [])
  if (!links.length) return
  event.preventDefault()
  const index = links.indexOf(document.activeElement as HTMLAnchorElement)
  if (index === -1) links[offset > 0 ? 0 : links.length - 1]?.focus()
  else if (index + offset < 0 || index + offset >= links.length) focus()
  else links[index + offset]?.focus()
}
watch([keyword, retry], ([q], _, cleanup) => {
  let cancelled = false
  failed.value = false
  loading.value = true
  entries.value = []
  const timer = window.setTimeout(async () => {
    try {
      const { data } = await productAPI.list({ page: 1, page_size: 5, search: q || undefined })
      if (!cancelled) entries.value = (data.data ?? []).slice(0, 5)
    } catch {
      if (!cancelled) failed.value = true
    } finally {
      if (!cancelled) loading.value = false
    }
  }, q ? 210 : 0)
  cleanup(() => { cancelled = true; window.clearTimeout(timer) })
}, { immediate: true })
</script>

<template>
  <div class="ug-searchbox" @keydown.down="move($event, 1)" @keydown.up="move($event, -1)" @keydown.esc="dismiss">
    <form role="search" class="ug-find" @submit.prevent="find">
      <label><Search :size="18" aria-hidden="true" /><input ref="input" v-model="phrase" type="search" autocomplete="off" enterkeyhint="search"
        @compositionstart="composing = true" @compositionend="composing = false" :placeholder="t('unigift.store.placeholder')" :aria-label="t('unigift.search')" maxlength="128" /></label>
      <button type="submit" class="ug-button">{{ t('unigift.send') }}</button>
    </form>
    <div role="status" class="ug-find__hint">
      <template v-if="loading">{{ t('common.loading') }}</template>
      <template v-else-if="failed">{{ t('unigift.failed') }}</template>
      <template v-else-if="!entries.length">{{ t(keyword ? 'unigift.noResult' : 'unigift.noCards') }}</template>
      <template v-else>{{ t(keyword ? 'unigift.store.matches' : 'unigift.store.browse') }}</template>
    </div>
    <button v-if="failed" type="button" class="ug-link ug-find__retry" @click="retry++">{{ t('errorBoundary.retry') }}</button>
    <div v-else-if="!loading && !entries.length" class="ug-find__empty"><SearchX :size="28" />{{ t('unigift.catalog.emptyHint') }}</div>
    <ul ref="results" class="ug-suggestions" :aria-busy="loading">
      <li v-for="item in entries" :key="item.slug">
        <RouterLink :to="{ name: 'product-detail', params: { slug: item.slug } }" @click="emit('close')">
          <GiftArt v-if="appleFace(item)" :product="item" compact />
          <span v-else class="ug-find__image">
            <img v-if="getFirstImageUrl(item.images) && !missing.has(item.slug)" :src="getFirstImageUrl(item.images)" alt="" @error="missing.add(item.slug)" />
            <Package v-else :size="22" aria-hidden="true" />
          </span>
          <span class="ug-find__title">{{ getLocalizedText(item.title) || t('unigift.catalog.untitled') }}<small>{{ t(status(item)) }}</small></span>
          <strong v-if="price(item)">{{ price(item) }}</strong><ChevronRight :size="16" aria-hidden="true" />
        </RouterLink>
      </li>
    </ul>
    <RouterLink class="ug-link ug-find__all" :to="destination" @click="emit('close')">{{ t(keyword ? 'unigift.store.seeResults' : 'unigift.all') }}<ArrowUpRight :size="17" /></RouterLink>
  </div>
</template>

<style scoped>
.ug-find { display: flex; gap: 10px; }
.ug-find label { display: flex; flex: 1; align-items: center; gap: 9px; padding-inline: 14px; background: var(--ug-bg); border-radius: 16px; color: var(--ug-muted); }
.ug-find label:focus-within { box-shadow: inset 0 0 0 2px var(--ug-accent); }
.ug-find label input[type=search] { background: transparent; border: 0; outline: 0; color: var(--ug-text); width: 0; flex: 1; height: 44px; }
.ug-find .ug-button { padding-inline: 20px; }
.ug-find__hint { margin: 24px 0 8px; color: var(--ug-muted); font-size: 13px; }
.ug-find__image { display: grid; place-items: center; height: 42px; border-radius: 12px; overflow: hidden; background: var(--ug-bg); }
.ug-find__image img { width: 100%; height: 100%; object-fit: contain; }
.ug-suggestions a { display: grid; align-items: center; gap: 12px; grid-template-columns: 55px minmax(0, 1fr) auto 16px; padding: 10px 0; font-size: 14px; font-weight: 540; }
.ug-suggestions a > svg { grid-column: 4; color: var(--ug-muted); }
.ug-suggestions .ug-art { border-radius: 10px; }
.ug-suggestions li + li { border-top: 1px solid var(--ug-line); }
.ug-find__title { overflow-wrap: anywhere; }
.ug-find__title small { display: block; font-size: 12px; font-weight: 430; color: var(--ug-muted); }
.ug-suggestions strong { font-size: 14px; font-weight: 610; max-width: 9em; overflow-wrap: anywhere; }
.ug-suggestions a:hover .ug-find__title { color: var(--ug-accent); }
.ug-find__all, .ug-find__retry { font-size: 14px; min-height: 44px; }
.ug-find__empty { display: grid; justify-items: center; gap: 12px; padding-block: 22px; color: var(--ug-muted); font-size: 14px; }
@media (max-width:420px) {
  .ug-suggestions a { gap: 7px; grid-template-columns: 44px minmax(0, 1fr) auto 14px; }
  .ug-suggestions strong { font-size: 13px; max-width: 7em; }
  .ug-find .ug-button { padding-inline: 15px; }
}
</style>
