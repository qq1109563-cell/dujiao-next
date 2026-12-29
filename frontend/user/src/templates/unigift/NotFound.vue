<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useHead } from '@unhead/vue'
import { ArrowLeft, ChevronRight, ReceiptText } from 'lucide-vue-next'
import { useUserAuthStore } from '../../stores/userAuth'
import { useNotFound } from '../../composables/useNotFound'

const { t } = useI18n()
const { brandSiteName, goBack } = useNotFound()
const auth = useUserAuthStore()
useHead({ title: () => '404 · ' + brandSiteName.value, meta: [{ name: 'robots', content: 'noindex,nofollow' }] })
</script>

<template>
  <section class="ug-wrap ug-lost">
    <div aria-hidden="true" class="ug-lost-card">404</div>
    <h1>{{ t('unigift.shopV3.lost') }}</h1>
    <p>{{ t('unigift.shopV3.lostHint') }}</p>
    <RouterLink to="/" class="ug-button">{{ t('notFoundPage.backHome') }}<ChevronRight :size="18" /></RouterLink>
    <button type="button" class="ug-button ug-button--quiet" @click="goBack">
      <ArrowLeft :size="18" aria-hidden="true" />{{ t('notFoundPage.backPrevious') }}
    </button>
    <RouterLink class="ug-link" :to="auth.isAuthenticated ? '/me/orders' : '/guest/orders'">
      <ReceiptText :size="17" aria-hidden="true" />{{ t('unigift.orderLookup') }}
    </RouterLink>
  </section>
</template>

<style scoped>
.ug-lost { padding-block: clamp(54px, 10vh, 130px); display: grid; justify-items: center; text-align: center; gap: 15px; }
.ug-lost-card { position: relative; isolation: isolate; margin-bottom: 14px; display: grid; place-items: center; width: 148px; aspect-ratio: 1.58; background: white; border-radius: 14px; box-shadow: 0 12px 23px -9px #2b184633; color: #6633bd; font-size: 40px; font-weight: 680; letter-spacing: -.04em; }
.ug-lost-card::after { content: ''; position: absolute; z-index: -1; inset: 0; border-radius: inherit; transform: rotate(-12deg); background: linear-gradient(145deg,#e3d7fc,#f7f3ff); }
.ug-lost h1 { font-size: clamp(25px, 4vw, 38px); font-weight: 660; letter-spacing: -.035em; }
.ug-lost p { max-width: 38ch; font-size: 15px; line-height: 1.7; color: var(--ug-muted); text-wrap: pretty; }
.ug-lost .ug-button { min-width: min(216px, 100%); margin-top: 10px; }
.ug-lost .ug-link { min-height: 44px; font-size: 14px; gap: 6px; }
</style>
