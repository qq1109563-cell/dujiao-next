<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Gift } from 'lucide-vue-next'
import { getFirstImageUrl } from '../../../utils/image'
import { appleFace, type Product } from '../catalog'

const props = defineProps<{ product: Product; face?: number | null; stacked?: boolean; compact?: boolean; expanded?: boolean }>()
const face = computed(() => props.face ?? appleFace(props.product))
// Apple Gift Card e-mail designs, from https://www.apple.com/shop/buy-giftcard/giftcard
// The catalog image still takes precedence if the merchant replaces the shared original.
const designs: Record<number, string> = {
  5: 'convo',
  10: 'lofi',
  20: 'melted',
  50: 'geode',
  100: 'melted',
  200: 'fogcamo',
  500: 'convo',
  1000: 'lofi',
}
const assets = import.meta.glob<string>('../art/**/*.webp', { eager: true, query: '?url', import: 'default' })
const sizes = computed(() => props.expanded ? '600px' : props.compact ? '(max-width: 640px) 14vw, 88px'
  : props.stacked ? '(max-width: 480px) 25vw, (max-width: 760px) 114px, min(12vw, 150px)'
    : '(max-width: 880px) 28vw, min(15vw, 185px)')
const source = computed(() => getFirstImageUrl(props.product.images))
const custom = computed(() => Boolean(source.value && !source.value.endsWith('/store/apple-gift-card.png')))
const failedCustomSource = ref('')
const failedArtSource = ref('')
watch([source, face, () => props.product.slug], () => {
  failedCustomSource.value = ''
  failedArtSource.value = ''
}, { flush: 'sync' })
function failCustom(url: string) {
  if (url && url === source.value) failedCustomSource.value = url
}
function failArt(url: string | undefined) {
  if (url && url === art.value.full) failedArtSource.value = url
}
const art = computed(() => {
  const name = (designs[face.value ?? 0] ?? 'geode') + '.webp'
  const full = assets['../art/' + name]
  const sources = [176, 336].map(w => assets['../art/' + w + '/' + name] + ' ' + w + 'w')
  return { full, srcset: [...sources, full + ' 600w'].join(', ') }
})
const artKey = computed(() => `${props.product.slug}:${source.value}:${face.value ?? 'generic'}`)
</script>

<template>
  <div :key="artKey" class="ug-art" :class="{ 'ug-art--stack': stacked, 'ug-art--small': compact }" :data-face="face" aria-hidden="true">
    <div class="ug-sheet ug-sheet--front">
      <img v-if="custom && failedCustomSource !== source" :src="source" alt="" class="ug-art__custom" decoding="async" :loading="compact ? 'lazy' : 'eager'" :fetchpriority="compact ? 'low' : 'high'" @error="failCustom(source)" />
      <template v-else-if="face && failedArtSource !== art.full">
        <img :sizes="sizes" :srcset="art.srcset" :src="art.full" alt="" width="600" height="600" decoding="async" :loading="compact ? 'lazy' : 'eager'" :fetchpriority="compact ? 'low' : 'high'" @error="failArt(art.full)" />
        <span v-if="!compact" class="ug-art__amount">${{ face }}</span>
      </template>
      <Gift v-else :size="32" />
    </div>
  </div>
</template>

<style scoped>
.ug-art {
  --art-tone: #edeaf8;
  display: grid;
  isolation: isolate;
  place-items: center;
  width: 100%;
  aspect-ratio: 1.32;
  border-radius: 26px;
  background: linear-gradient(152deg, #fafafa 10%, var(--art-tone));
  container-type: inline-size;
}
.ug-art[data-face="5"] { --art-tone: #e5f5ee; }
.ug-art[data-face="10"] { --art-tone: #ffeedc; }
.ug-art[data-face="20"] { --art-tone: #e6ecfc; }
.ug-art[data-face="100"] { --art-tone: #fce7e9; }
.ug-art[data-face="200"] { --art-tone: #dfeef9; }
.ug-art[data-face="500"] { --art-tone: #e5f2ec; }
.ug-art[data-face="1000"] { --art-tone: #ffe8d5; }
.ug-sheet {
  grid-area: 1 / 1;
  display: grid;
  place-items: center;
  position: relative;
  width: 75%;
  aspect-ratio: 1.585;
  border-radius: 4cqw;
  background: linear-gradient(145deg, #fff 12%, #fcfcff 54%, #f4f4fa);
  box-shadow: inset 0 0 0 1px #ffffffdf, 0 0 0 1px #26223f08, 0 1.3cqw 1.8cqw -.9cqw #2f275320, 0 5cqw 7.5cqw -2.8cqw #32296040;
  overflow: hidden;
}
.ug-sheet img { width: 41%; height: auto; object-fit: contain; user-select: none; }
.ug-sheet img.ug-art__custom { position: absolute; width: 100%; height: 100%; }
.ug-art__amount { position: absolute; right: 7.2%; top: 10%; color: #313137; font: 600 3.3cqw/1.1 -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; letter-spacing: -.045em; }
.ug-art--stack { border-radius: 0; background: none; }
.ug-art--stack .ug-sheet { width: 100%; border-radius: 5.5cqw; box-shadow: inset 0 0 0 1px white, 0 0 0 1px #26223f0c, 0 3cqw 5cqw -2cqw #36294d22, 0 9cqw 13cqw -5cqw #28224038; }
.ug-art--stack .ug-art__amount { font-size: 4.35cqw; letter-spacing: -.02em; }
.ug-art--small { border-radius: 16px; }
.ug-art--small .ug-sheet { width: 72%; }
@media (prefers-reduced-motion: no-preference) {
  .ug-art:not(.ug-art--stack,.ug-art--small) .ug-sheet--front { animation: ug-place .34s cubic-bezier(.2,.7,.2,1); }
  @keyframes ug-place { from { opacity: .4; translate: 0 6px; } }
}
</style>
