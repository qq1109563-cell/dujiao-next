<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowUpRight, Gift } from 'lucide-vue-next'
import { getFirstImageUrl } from '../../../utils/image'
import { appleFace, type Product } from '../catalog'
import { useOffer } from '../useOffer'
import GiftArt from './GiftArt.vue'

defineProps<{ products: Product[] }>()
const { t } = useI18n()
const { getLocalizedText, price, status } = useOffer()
const failed = ref(new Set<string>())
</script>

<template>
  <ul class="ug-grid">
    <li v-for="item in products" :key="item.slug">
      <RouterLink :to="{ name: 'product-detail', params: { slug: item.slug } }">
        <GiftArt v-if="appleFace(item)" :product="item" compact />
        <div v-else class="ug-thumb">
          <img v-if="getFirstImageUrl(item.images) && !failed.has(item.slug)" loading="lazy" :src="getFirstImageUrl(item.images)" alt="" @error="failed.add(item.slug)" />
          <Gift v-else :size="40" :stroke-width="1.2" />
        </div>
        <div class="ug-info">
          <template v-if="appleFace(item)">
            <p>{{ t('unigift.apple') }} · {{ t('unigift.us') }}</p>
            <h3 class="ug-grid-face">US${{ appleFace(item) }}</h3>
          </template>
          <h3 v-else>{{ getLocalizedText(item.title) }}</h3>
          <div class="ug-summary">
            <span v-if="price(item)">{{ price(item) }}</span>
            <span>{{ t(status(item)) }}</span><ArrowUpRight :size="19" />
          </div>
        </div>
      </RouterLink>
    </li>
  </ul>
</template>

<style scoped>
.ug-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 20px; }
.ug-grid:has(li:nth-child(5):last-child) { grid-template-columns: repeat(5, minmax(0, 1fr)); }
.ug-grid li { display: flex; min-width: 0; }
.ug-grid a { flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 8px; background: white; border-radius: 22px; transition: transform .2s, box-shadow .2s; }
.ug-thumb { display: grid; place-items: center; aspect-ratio: 1.32; background: #f4f4f6; border-radius: 16px; overflow: hidden; }
.ug-thumb img { width: 100%; height: 100%; object-fit: contain; }
.ug-info { flex: 1; display: flex; flex-direction: column; padding: 16px 10px 10px; overflow-wrap: anywhere; }
.ug-info h3 { font-size: 17px; line-height: 1.35; letter-spacing: -.025em; font-weight: 630; margin-bottom: 18px; }
.ug-info p { font-size: 12px; color: var(--ug-muted); margin-bottom: 5px; }
.ug-info h3.ug-grid-face { font-size: clamp(22px, 2.05vw, 27px); font-weight: 610; letter-spacing: -.045em; }
.ug-summary { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin-top: auto; }
.ug-summary span { font-size: 16px; font-weight: 590; }
.ug-summary span:last-of-type { color: var(--ug-muted); font-size: 13px; font-weight: 450; }
.ug-summary svg { margin-left: auto; }
@media (hover:hover) { .ug-grid a:hover { transform: translateY(-3px); box-shadow: 0 12px 32px #30285b0b; } }
@media (max-width: 1120px) { .ug-grid, .ug-grid:has(li:nth-child(5):last-child) { grid-template-columns: repeat(3,minmax(0,1fr)); } }
@media (max-width: 730px) {
  .ug-grid, .ug-grid:has(li:nth-child(5):last-child) { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; }
  .ug-info { padding: 12px 5px 7px; }
  .ug-info h3 { font-size: 16px; margin-bottom: 13px; }
  .ug-info p { font-size: 11px; }
  .ug-grid a { padding: 6px; border-radius: 18px; }
}
</style>
