<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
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
      <picture v-if="current.image || current.mobile_image">
        <source v-if="current.mobile_image" media="(max-width: 767px)" :srcset="getImageUrl(current.mobile_image)" />
        <img loading="lazy" :src="getImageUrl(current.image || current.mobile_image)" :alt="title ? '' : t('nav.notice')"
          :width="current.width || 1200" :height="current.height || 480" />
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
