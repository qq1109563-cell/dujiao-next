<script setup lang="ts">
import { ChevronLeft } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { useHead } from '@unhead/vue'
import { useFooterConfig } from '../../../composables/useFooterConfig'
import '../styles/orders.css'

const props = defineProps<{
  title: string
  back?: string
  backText?: string
  step?: 'cart' | 'checkout' | 'payment'
}>()
const { t } = useI18n()
const { brandSiteName } = useFooterConfig()
useHead({ title: () => props.title + ' - ' + brandSiteName.value })
</script>

<template>
  <div class="ug-wrap ug-order">
    <header class="uo-header">
      <RouterLink v-if="back" :to="back" class="uo-link uo-back">
        <ChevronLeft aria-hidden="true" :size="16" />{{ backText || t('unigift.orders.previous') }}
      </RouterLink>
      <div class="uo-line">
        <h1>{{ title }}</h1>
        <ol v-if="step" class="uo-steps">
          <li v-for="(label, index) in [t('cart.title'), t('unigift.orders.checkOrder'), t('unigift.orders.pay')]"
            :key="label" :aria-current="step === ['cart', 'checkout', 'payment'][index] ? 'step' : undefined">
            {{ label }}
          </li>
        </ol>
        <slot name="action" />
      </div>
    </header>
    <slot />
  </div>
</template>
