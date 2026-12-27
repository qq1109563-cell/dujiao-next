<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Gift } from 'lucide-vue-next'
import { getFirstImageUrl } from '../../../utils/image'
import { appleFace, type Product } from '../catalog'
import geode from '../art/geode.webp'
import melted from '../art/melted.webp'
import lofi from '../art/lofi.webp'
import convo from '../art/convo.webp'
import fogcamo from '../art/fogcamo.webp'

const props = defineProps<{ product: Product; face?: number | null; stacked?: boolean; compact?: boolean }>()
const face = computed(() => props.face ?? appleFace(props.product))
// Apple Gift Card e-mail designs, from https://www.apple.com/shop/buy-giftcard/giftcard
// The catalog image still takes precedence if the merchant replaces the shared original.
const designs: Record<number, string> = { 50: geode, 100: melted, 200: fogcamo, 500: convo, 1000: lofi }
const source = computed(() => getFirstImageUrl(props.product.images))
const custom = computed(() => source.value && !source.value.endsWith('/store/apple-gift-card.png'))
const failed = ref(false)
watch(source, () => { failed.value = false })
const art = computed(() => designs[face.value ?? 0] ?? geode)
</script>

<template>
  <div class="ug-art" :class="{ 'ug-art--stack': stacked, 'ug-art--small': compact }" :data-face="face" aria-hidden="true">
    <div v-if="stacked" class="ug-sheet ug-sheet--rear" />
    <div v-if="stacked" class="ug-sheet ug-sheet--middle" />
    <div :key="product.slug" class="ug-sheet ug-sheet--front">
      <img v-if="custom && !failed" :src="source" alt="" class="ug-art__custom" @error="failed = true" />
      <template v-else-if="face">
        <img :src="art" alt="" width="600" height="600" :loading="compact ? 'lazy' : 'eager'" :fetchpriority="compact ? 'auto' : 'high'" />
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
.ug-art--stack .ug-sheet { width: 71%; }
.ug-sheet--rear { transform: translate(7%, -20%) rotate(13deg); background: linear-gradient(106deg,#d4cfff,#eee9ff); }
.ug-sheet--middle { transform: translate(-6%, -6%) rotate(-13deg); background: linear-gradient(145deg,#fff1ee,#ffd6cb); }
.ug-art--stack .ug-sheet--front { transform: translate(1%, 10%) rotate(-4deg); }
.ug-art--small { border-radius: 16px; }
.ug-art--small .ug-sheet { width: 72%; }
@media (prefers-reduced-motion: no-preference) {
  .ug-sheet--front { animation: ug-place .34s cubic-bezier(.2,.7,.2,1); }
  @keyframes ug-place { from { opacity: .4; translate: 0 6px; } }
}
</style>
