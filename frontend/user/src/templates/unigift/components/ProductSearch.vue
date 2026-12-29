<script setup lang="ts">
import { computed, ref, shallowRef, useId, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ArrowUpRight, Search, SearchX } from 'lucide-vue-next'
import { productAPI } from '../../../api/product'
import { appleFace, isAppleGiftCardSlug, type Product } from '../catalog'
import { matchingFaces, productKeyword } from '../storefront'

const props = defineProps<{ initial: string }>()
const emit = defineEmits<{ close: [] }>()
const router = useRouter()
const { t } = useI18n()
const input = ref<HTMLInputElement>()
const results = ref<HTMLUListElement>()
const resultsId = useId()
const phrase = ref(props.initial)
const composing = ref(false)
let confirming = false
const keyword = computed(() => productKeyword(phrase.value))
const entries = ref<Product[]>([])
const loading = ref(false)
const failed = ref(false)
const retry = ref(0)
const suggestions = shallowRef<typeof import('./ProductSuggestions.vue').default>()
const destination = computed(() => ({ path: '/products', query: keyword.value ? { q: keyword.value } : {} }))
function focus() { input.value?.focus() }
defineExpose({ focus })
function find() {
  if (composing.value || confirming) return
  emit('close')
  void router.push(destination.value)
}
function retrySearch() {
  // The retry button disappears while loading. Keep focus inside the search form.
  focus()
  retry.value++
}
function onKeydown(event: KeyboardEvent) {
  // WebKit can report compositionend before the Enter that confirms a candidate.
  const ime = composing.value || event.isComposing || event.keyCode === 229
  confirming = ime && event.key === 'Enter'
  if (ime || event.defaultPrevented) return
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
    return
  }
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !entries.value.length) return
  const links = Array.from(results.value?.querySelectorAll('a') ?? [])
  if (!links.length) return
  const active = document.activeElement
  const activeLink = links.find(link => link === active || link.contains(active))
  if (!activeLink && active !== input.value) return
  event.preventDefault()
  const offset = event.key === 'ArrowDown' ? 1 : -1
  const index = activeLink ? links.indexOf(activeLink) : -1
  if (index === -1) links[offset > 0 ? 0 : links.length - 1]?.focus()
  else if (index + offset < 0 || index + offset >= links.length) focus()
  else links[index + offset]?.focus()
}
watch([keyword, retry, composing], ([q, attempt, editing], previous, cleanup) => {
  failed.value = false
  loading.value = !editing
  entries.value = []
  if (editing) return
  let cancelled = false
  const timer = window.setTimeout(async () => {
    try {
      // Keep the input and submit action available even when thumbnail code is still loading.
      const [{ data }, view] = await Promise.all([
        productAPI.list({ page: 1, page_size: 5, search: q || undefined }),
        import('./ProductSuggestions.vue'),
      ])
      if (cancelled) return
      suggestions.value = view.default
      const rows = data.data ?? []
      entries.value = matchingFaces(rows, q, data.pagination?.total ?? rows.length)
        .filter(item => !isAppleGiftCardSlug(item.slug) || appleFace(item) !== null)
        .slice(0, 5)
    } catch {
      if (!cancelled) failed.value = true
    } finally {
      if (!cancelled) loading.value = false
    }
  }, q ? (previous && attempt !== previous[1] ? 0 : 210) : 0)
  cleanup(() => { cancelled = true; window.clearTimeout(timer) })
}, { immediate: true, flush: 'sync' })
</script>

<template>
  <div class="ug-searchbox" @keydown="onKeydown">
    <form role="search" class="ug-find" @submit.prevent="find">
      <label><Search :size="18" aria-hidden="true" /><input ref="input" v-model="phrase" type="search" autocomplete="off" enterkeyhint="search"
        :aria-controls="resultsId" @keyup="confirming = false" @blur="confirming = false" @change="composing = false"
        @compositionstart="composing = true" @compositionend="composing = false" :placeholder="t('unigift.store.placeholder')" :aria-label="t('unigift.search')" maxlength="128" /></label>
      <button type="submit" class="ug-button">{{ t('unigift.send') }}</button>
    </form>
    <div v-show="!composing" role="status" class="ug-find__hint" aria-atomic="true">
      <template v-if="loading">{{ t('common.loading') }}</template>
      <template v-else-if="failed">{{ t('unigift.failed') }}</template>
      <template v-else-if="!entries.length">{{ t(keyword ? 'unigift.noResult' : 'unigift.noCards') }}</template>
      <template v-else>{{ t(keyword ? 'unigift.store.matches' : 'unigift.store.browse') }}</template>
    </div>
    <button v-if="failed" type="button" class="ug-link ug-find__retry" @click="retrySearch">{{ t('errorBoundary.retry') }}</button>
    <div v-else-if="!composing && keyword && !loading && !entries.length" class="ug-find__empty"><SearchX :size="28" aria-hidden="true" />{{ t('unigift.catalog.emptyHint') }}</div>
    <ul :id="resultsId" ref="results" class="ug-suggestions" :aria-busy="loading">
      <component :is="suggestions" v-if="suggestions && entries.length" :entries="entries" @close="emit('close')" />
    </ul>
    <RouterLink v-if="!composing" class="ug-link ug-find__all" :to="destination" @click="emit('close')">{{ t(keyword ? 'unigift.store.seeResults' : 'unigift.all') }}<ArrowUpRight :size="17" /></RouterLink>
  </div>
</template>

<style scoped>
.ug-find { display: flex; gap: 10px; }
.ug-find label { display: flex; flex: 1; align-items: center; gap: 9px; padding-inline: 14px; background: var(--ug-bg); border-radius: 16px; color: var(--ug-muted); }
.ug-find label:focus-within { box-shadow: inset 0 0 0 2px var(--ug-accent); }
.ug-find label input[type=search] { background: transparent; border: 0; outline: 0; color: var(--ug-text); width: 0; flex: 1; height: 44px; }
.ug-find .ug-button { padding-inline: 20px; }
.ug-find__hint { margin: 24px 0 8px; color: var(--ug-muted); font-size: 13px; }
.ug-find__all, .ug-find__retry { font-size: 14px; min-height: 44px; }
.ug-find__empty { display: grid; justify-items: center; gap: 12px; padding-block: 22px; color: var(--ug-muted); font-size: 14px; }
@media (max-width:420px) {
  .ug-find .ug-button { padding-inline: 15px; }
}
</style>
