<script setup lang="ts">
import { ReceiptText, ShoppingBag } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { useUserAuthStore } from '../../../stores/userAuth'

defineProps<{ expired?: boolean }>()
const auth = useUserAuthStore()
const { t } = useI18n()
</script>

<template>
  <section class="uo-panel uo-blank ug-empty-cart">
    <span class="ug-bag-art"><ShoppingBag :size="39" :stroke-width="1.4" aria-hidden="true" /></span>
    <h2>{{ t(expired ? 'unigift.shopV3.expired' : 'cart.empty') }}</h2>
    <p v-if="!expired" class="uo-note">{{ t('unigift.shopV3.empty') }}</p>
    <RouterLink to="/products" class="ug-button">{{ t('unigift.orders.browse') }}</RouterLink>
    <RouterLink :to="auth.isAuthenticated ? '/me/orders' : '/guest/orders'" class="ug-link">
      <ReceiptText :size="16" aria-hidden="true" />{{ t('unigift.orderLookup') }}
    </RouterLink>
  </section>
</template>

<style scoped>
.uo-blank.ug-empty-cart { gap: 13px; padding-block: clamp(32px, 8vw, 84px); }
.ug-bag-art { color: var(--ug-accent); background: linear-gradient(145deg, #f5f1ff, #ebe6fb); border-radius: 25px; width: 80px; height: 80px; display: grid; place-items: center; margin-bottom: 6px; }
.ug-empty-cart h2 { max-width: 32ch; text-wrap: balance; font-size: clamp(21px, 3vw, 29px); }
.ug-empty-cart .ug-button { margin-top: 9px; min-width: min(220px, 100%); }
.ug-empty-cart .ug-link { min-height: 44px; font-size: 14px; gap: 6px; }
</style>
