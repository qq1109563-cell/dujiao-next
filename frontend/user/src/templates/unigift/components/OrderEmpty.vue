<script setup lang="ts">
import { ShoppingBag } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>

<template>
  <section class="uo-panel uo-blank">
    <ShoppingBag :size="56" :stroke-width="1.25" aria-hidden="true" />
    <h2>{{ t('cart.empty') }}</h2>
    <RouterLink to="/products" class="ug-button">{{ t('unigift.orders.browse') }}</RouterLink>
  </section>
</template>
