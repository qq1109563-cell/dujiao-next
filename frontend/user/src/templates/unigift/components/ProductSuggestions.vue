<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Package } from 'lucide-vue-next'
import { getFirstImageUrl } from '../../../utils/image'
import { appleFace, type Product } from '../catalog'
import { useOffer } from '../useOffer'
import GiftArt from './GiftArt.vue'

defineProps<{ entries: Product[] }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const { getLocalizedText, price, status } = useOffer()
const missing = ref(new Set<string>())
function markMissing(slug: string) {
  missing.value = new Set(missing.value).add(slug)
}
</script>

<template>
  <li v-for="item in entries" :key="item.slug">
    <RouterLink :to="{ name: 'product-detail', params: { slug: item.slug } }" @click="emit('close')">
      <GiftArt v-if="appleFace(item)" :product="item" compact />
      <span v-else class="ug-find__image">
        <img v-if="getFirstImageUrl(item.images) && !missing.has(item.slug)" :src="getFirstImageUrl(item.images)" alt="" @error="markMissing(item.slug)" />
        <Package v-else :size="22" aria-hidden="true" />
      </span>
      <span class="ug-find__title">{{ getLocalizedText(item.title) || t('unigift.catalog.untitled') }}<small>{{ t(status(item)) }}</small></span>
      <strong v-if="price(item)">{{ price(item) }}</strong><ChevronRight :size="16" aria-hidden="true" />
    </RouterLink>
  </li>
</template>

<style scoped>
.ug-find__image { display: grid; place-items: center; height: 42px; border-radius: 12px; overflow: hidden; background: var(--ug-bg); }
.ug-find__image img { width: 100%; height: 100%; object-fit: contain; }
a { display: grid; align-items: center; gap: 12px; grid-template-columns: 55px minmax(0, 1fr) auto 16px; padding: 10px 0; font-size: 14px; font-weight: 540; }
a > svg { grid-column: 4; color: var(--ug-muted); }
.ug-art { border-radius: 10px; }
li + li { border-top: 1px solid var(--ug-line); }
.ug-find__title { overflow-wrap: anywhere; }
.ug-find__title small { display: block; font-size: 12px; font-weight: 430; color: var(--ug-muted); }
strong { font-size: 14px; font-weight: 610; max-width: 9em; overflow-wrap: anywhere; }
a:hover .ug-find__title { color: var(--ug-accent); }
@media (max-width:420px) {
  a { gap: 7px; grid-template-columns: 44px minmax(0, 1fr) auto 14px; }
  strong { font-size: 13px; max-width: 7em; }
}
</style>
