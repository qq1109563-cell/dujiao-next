<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Bell, ChevronRight, X } from 'lucide-vue-next'
import { useStockWatch } from '../useStockWatch'
import { appleFace } from '../catalog'

const stock = useStockWatch()
const { t } = useI18n()
</script>

<template>
  <section class="um-reminders um-surface" aria-labelledby="um-watch-heading">
    <div class="um-line">
      <h2 id="um-watch-heading"><Bell :size="20" aria-hidden="true" />{{ t('unigift.store.alerts') }}</h2>
      <RouterLink to="/products" class="ug-link">{{ t('unigift.all') }}<ChevronRight :size="15" aria-hidden="true" /></RouterLink>
    </div>
    <p class="um-muted" role="status">{{ t(!stock.watched.length ? 'unigift.memberV3.noAlerts' : stock.sessionOnly ? 'unigift.temporary' : 'unigift.watchInfo') }}</p>
    <template v-if="stock.watched.length">
      <p v-if="stock.status === 'offline' || stock.status === 'failed'" class="um-warning" role="status">
        {{ t(stock.status === 'offline' ? 'unigift.store.offline' : 'unigift.store.checkFailed') }}
        <button v-if="stock.status === 'failed'" class="ug-link" type="button" @click="stock.retry()">{{ t('errorBoundary.retry') }}</button>
      </p>
      <ul>
        <li v-for="slug in stock.watched" :key="slug" class="um-reminder">
          <RouterLink :to="{ name: 'product-detail', params: { slug } }">
            <span>{{ t('unigift.apple') }} · US${{ appleFace({ slug }) }}</span>
            <small v-if="stock.arrivals.some(item => item.slug === slug)" class="um-success">{{ t('unigift.available') }}</small>
            <small v-else-if="stock.status === 'ready'" class="um-muted">{{ t(stock.latest.some(item => item.slug === slug) ? 'unigift.store.waiting' : 'unigift.store.notListed') }}</small>
            <ChevronRight :size="15" aria-hidden="true" />
          </RouterLink>
          <button type="button" class="ug-icon" :aria-label="t('unigift.store.removeAlert', { amount: appleFace({ slug }) })" @click="stock.toggle(slug)"><X :size="17" aria-hidden="true" /></button>
        </li>
      </ul>
    </template>
  </section>
</template>
