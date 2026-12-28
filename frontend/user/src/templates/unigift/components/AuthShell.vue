<script setup lang="ts">
import { useHead } from '@unhead/vue'
import { ChevronLeft, ReceiptText } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import '../styles/auth.css'

const props = defineProps<{ title: string; subtitle?: string; brand: string }>()
const { t } = useI18n()
useHead({ title: () => props.title + ' - ' + props.brand })
</script>

<template>
  <div class="ug-wrap ug-access">
    <nav class="ug-access__nav" :aria-label="t('unigift.main')">
      <RouterLink to="/"><ChevronLeft :size="16" aria-hidden="true" />{{ t('auth.login.backHome') }}</RouterLink>
      <RouterLink to="/guest/orders"><ReceiptText :size="16" aria-hidden="true" />{{ t('unigift.authV3.guest') }}</RouterLink>
    </nav>
    <section class="ug-access__sheet" aria-labelledby="ug-access-title">
      <header>
        <h1 id="ug-access-title">{{ title }}</h1>
        <p v-if="subtitle">{{ subtitle }}</p>
      </header>
      <slot />
    </section>
    <div v-if="$slots.links" class="ug-access__links"><slot name="links" /></div>
  </div>
</template>
