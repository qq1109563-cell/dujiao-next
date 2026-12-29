<script setup lang="ts">
import { nextTick, onMounted } from 'vue'
import OrderDetailPage from './components/OrderDetailPage.vue'

const focusMain = () => {
  nextTick(() => {
    const main = document.getElementById('ug-main')
    if (main instanceof HTMLElement) main.focus({ preventScroll: true })
  })
}

onMounted(focusMain)
</script>

<template>
  <OrderDetailPage :key="String($route.params.order_no)" guest />
</template>
