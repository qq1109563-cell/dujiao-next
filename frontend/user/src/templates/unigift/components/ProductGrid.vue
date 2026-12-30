<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Package } from 'lucide-vue-next'
import { getFirstImageUrl } from '../../../utils/image'
import { appleFace, type Product } from '../catalog'
import { useOffer } from '../useOffer'
import GiftArt from './GiftArt.vue'

const props = withDefaults(defineProps<{ products: Product[]; heading?: 'h2' | 'h3' }>(), { heading: 'h3' })
const { t } = useI18n()
const { getLocalizedText, price, status } = useOffer()
const failed = ref(new Set<string>())
function markImageFailed(image: string) {
  failed.value = new Set(failed.value).add(image)
}
const entries = computed(() => props.products.map(item => ({
  item,
  face: appleFace(item),
  image: getFirstImageUrl(item.images),
  name: getLocalizedText(item.title) || t('unigift.catalog.untitled'),
  category: getLocalizedText(item.category?.name),
  amount: price(item),
  availability: status(item),
})))
</script>

<template>
  <ul class="ug-grid">
    <li v-for="entry in entries" :key="entry.item.slug">
      <RouterLink :to="{ name: 'product-detail', params: { slug: entry.item.slug } }">
        <GiftArt v-if="entry.face" :product="entry.item" compact />
        <div v-else class="ug-thumb">
          <img v-if="entry.image && !failed.has(entry.image)" loading="lazy" decoding="async" :src="entry.image" alt="" @error="markImageFailed(entry.image)" />
          <Package v-else :size="40" :stroke-width="1.3" aria-hidden="true" />
        </div>
        <div class="ug-info">
          <template v-if="entry.face">
            <p>{{ t('unigift.apple') }} · {{ t('unigift.us') }}</p>
            <component :is="heading" class="ug-grid-face">US${{ entry.face }}</component>
          </template>
          <template v-else>
            <p v-if="entry.category && entry.category !== entry.name">{{ entry.category }}</p>
            <component :is="heading" class="ug-grid-name">{{ entry.name }}</component>
          </template>
          <div class="ug-summary">
            <div>
              <strong v-if="entry.amount">{{ entry.amount }}</strong>
              <span :class="{ 'ug-ready': entry.availability === 'unigift.available' }">{{ t(entry.availability) }}</span>
            </div>
            <ChevronRight :size="17" :stroke-width="1.9" aria-hidden="true" />
          </div>
        </div>
      </RouterLink>
    </li>
  </ul>
</template>

<style scoped>
.ug-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: clamp(14px,1.55vw,22px); }
@media (min-width: 1121px) { .ug-grid:has(li:nth-child(5):last-child) { grid-template-columns: repeat(5,minmax(0,1fr)); } }
.ug-grid li { display: flex; min-width: 0; }
.ug-grid a { flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 8px; background: var(--ug-surface); border-radius: 24px; box-shadow: 0 1px 3px #18152006; transition: transform .2s, box-shadow .2s; }
.ug-grid a:active { transform: scale(.984); }
.ug-thumb { position: relative; display: grid; place-items: center; aspect-ratio: 1.32; background: #f5f5f7; color: var(--ug-muted); border-radius: 16px; overflow: hidden; }
.ug-thumb img { position: absolute; width: 100%; height: 100%; object-fit: contain; }
.ug-info { flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 17px 11px 10px; overflow-wrap: anywhere; }
.ug-info p, .ug-grid-name { display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden; }
.ug-info p { -webkit-line-clamp: 1; font-size: 12px; color: var(--ug-muted); margin-bottom: 5px; }
.ug-grid-name, .ug-grid-face { font-size: 18px; line-height: 1.35; letter-spacing: -.026em; font-weight: 630; margin-bottom: 20px; }
.ug-grid-name { -webkit-line-clamp: 3; }
.ug-grid-face { font-size: clamp(22px,2.05vw,27px); font-weight: 640; letter-spacing: -.045em; white-space: nowrap; }
.ug-summary { display: flex; align-items: center; gap: 5px; margin-top: auto; }
.ug-summary > div { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: 3px 10px; flex-wrap: wrap; }
.ug-summary strong { color: var(--ug-text); font-size: 17px; font-weight: 650; font-variant-numeric: tabular-nums; letter-spacing: -.02em; white-space: nowrap; }
.ug-summary span { display: inline-flex; align-items: center; gap: 5px; color: var(--ug-muted); font-size: 13px; font-weight: 470; }
.ug-summary span::before { content: ''; width: 6px; height: 6px; background: #94949d; flex: none; border-radius: 50%; }
.ug-summary span:not(.ug-ready) { color: #9898a1; font-weight: 450; }
.ug-summary span:not(.ug-ready)::before { background: #b2b2b9; }
.ug-summary .ug-ready { color: #166b48; font-weight: 520; }
.ug-summary .ug-ready::before { background: #15925f; box-shadow: 0 0 0 2px #15925f1f; }
.ug-summary svg { flex: none; color: var(--ug-muted); }
@media (hover:hover) { .ug-grid a:hover { transform: translateY(-3px); box-shadow: 0 10px 24px #30285b0d; } }
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .ug-summary svg { transition: transform .18s ease; }
  .ug-grid a:hover .ug-summary svg { transform: translateX(2px); }
}
@media (max-width: 1024px) { .ug-grid { grid-template-columns: repeat(3,minmax(0,1fr)); } }
@media (max-width: 730px) {
  .ug-grid { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; }
  .ug-info { padding: 13px 7px 8px; }
  .ug-grid-name { font-size: 16px; }
  .ug-grid-name, .ug-grid-face { margin-bottom: 13px; }
  .ug-info p { font-size: 11px; }
  .ug-grid a { padding: 6px; border-radius: 20px; }
  .ug-summary strong { font-size: 15px; }
  .ug-summary span { font-size: 12px; }
}
@media (max-width: 374px) {
  .ug-info { padding-inline: 4px; }
  .ug-summary svg { display: none; }
}
</style>
