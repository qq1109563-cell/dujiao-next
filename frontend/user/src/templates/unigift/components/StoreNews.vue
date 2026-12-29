<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { bannerAPI } from '../../../api/product'
import { useAnnouncement, type HomeAnnouncement } from '../../../composables/useAnnouncement'
import { useLocalized } from '../../../composables/useProduct'
import { useAppStore } from '../../../stores/app'
import { getImageUrl } from '../../../utils/image'
import { safeLink } from '../catalog'

interface Banner {
  title?: Record<string, string>
  subtitle?: Record<string, string>
  image?: string
  mobile_image?: string
  link_type?: string
  link_value?: string
  open_in_new_tab?: boolean
  width?: number
  height?: number
}
const AnnouncementModal = defineAsyncComponent(() => import('../../../components/AnnouncementModal.vue'))
const { t } = useI18n()
const { getLocalizedText } = useLocalized()
const app = useAppStore()
const { shouldShow } = useAnnouncement()
const announcement = computed<HomeAnnouncement | undefined>(() => app.config?.announcement)
const visible = ref(false)
const banners = ref<Banner[]>([])
const index = ref(0)
const current = computed(() => banners.value[index.value])
const title = computed(() => getLocalizedText(current.value?.title))
const subtitle = computed(() => getLocalizedText(current.value?.subtitle))
const desktopImage = computed(() => getImageUrl(current.value?.image || current.value?.mobile_image))
const mobileImage = computed(() => getImageUrl(current.value?.mobile_image))
const bannerKey = computed(() => `${index.value}:${desktopImage.value}:${mobileImage.value}`)
const failedImages = ref(new Set<string>())
const imageSource = computed(() => [desktopImage.value, mobileImage.value]
  .find(url => url && !failedImages.value.has(url)) || '')
const mobileSource = computed(() => mobileImage.value && !failedImages.value.has(mobileImage.value) ? mobileImage.value : '')
const pictureKey = computed(() => [bannerKey.value, imageSource.value, mobileSource.value].join('|'))
watch(bannerKey, () => { failedImages.value = new Set() })
function markImageFailed(event: Event) {
  const image = event.currentTarget as HTMLImageElement
  // currentSrc is absolute, while uploaded banner URLs are usually relative.
  const url = image.currentSrc || image.src
  const failed = [desktopImage.value, mobileImage.value].filter(src => {
    if (!src) return false
    try { return new URL(src, document.baseURI).href === url } catch { return false }
  })
  if (failed.length) failedImages.value = new Set([...failedImages.value, ...failed])
}
const link = computed(() => {
  if (current.value?.link_type === 'none') return ''
  const path = current.value?.link_value?.trim() || ''
  return /^\/(?![/\\])/.test(path) ? path : safeLink(path)
})
onMounted(async () => {
  visible.value = shouldShow(announcement.value)
  try {
    const response = await bannerAPI.list({ position: 'home_hero', limit: 5 })
    banners.value = response.data.data ?? []
  } catch {
    // An optional campaign must never block selecting a product.
    banners.value = []
  }
})
</script>

<template>
  <AnnouncementModal v-if="visible && announcement" v-model:visible="visible" :announcement="announcement" />
  <section v-if="current" class="ug-news ug-wrap">
    <component :is="link ? 'a' : 'div'" :href="link || undefined" :target="link && current.open_in_new_tab ? '_blank' : undefined"
      :rel="link ? 'noopener noreferrer' : undefined" :aria-label="link && !title ? t('common.learnMore') : undefined">
      <picture v-if="imageSource" :key="pictureKey" class="ug-news__picture">
        <source v-if="mobileSource" media="(max-width: 767px)" :srcset="mobileSource" />
        <img loading="lazy" decoding="async" fetchpriority="low" :src="imageSource" :alt="title ? '' : t('nav.notice')"
          :width="current.width || 1200" :height="current.height || 480" @error="markImageFailed" />
      </picture>
      <div v-if="title || subtitle" class="ug-news__text" aria-live="polite">
        <h2 v-if="title">{{ title }}</h2><p v-if="subtitle">{{ subtitle }}</p>
      </div>
    </component>
    <nav v-if="banners.length > 1" :aria-label="t('nav.notice')">
      <button class="ug-icon" :aria-label="t('common.previousBanner')" type="button" @click="index = (index - 1 + banners.length) % banners.length"><ChevronLeft /></button>
      <span>{{ index + 1 }} / {{ banners.length }}</span>
      <button class="ug-icon" :aria-label="t('common.nextBanner')" type="button" @click="index = (index + 1) % banners.length"><ChevronRight /></button>
    </nav>
  </section>
</template>

<style scoped>
.ug-news { margin-block: 36px 0; background: white; border-radius: 22px; overflow: hidden; }
.ug-news > a, .ug-news img { display: block; width: 100%; }
.ug-news picture { display: block; aspect-ratio: 5 / 2; background: #f4f4f7; }
.ug-news img { height: auto; aspect-ratio: 5 / 2; object-fit: cover; }
.ug-news__text { padding: 22px 26px; overflow-wrap: anywhere; }
.ug-news h2 { font-size: 21px; font-weight: 640; }
.ug-news p { color: var(--ug-muted); font-size: 15px; }
.ug-news nav { display: flex; gap: 12px; align-items: center; justify-content: center; color: var(--ug-muted); font-size: 13px; }
</style>
