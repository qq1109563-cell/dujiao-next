<script setup lang="ts">
import OrderDetailPage from './components/OrderDetailPage.vue'
</script>

<template>
  <OrderDetailPage :key="String($route.params.order_no)" guest />
</template>
