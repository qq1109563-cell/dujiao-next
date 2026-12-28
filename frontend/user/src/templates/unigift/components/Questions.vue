<script setup lang="ts">
import { nextTick, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ArrowUpRight, Plus } from 'lucide-vue-next'

defineProps<{ generic?: boolean }>()
const { t } = useI18n()
const route = useRoute()
const topics = [
  { id: 'region', question: 'regionQ', answer: 'detail.regionGuide' },
  { id: 'redeem', question: 'redeem', answer: 'detail.redeemGuide' },
  { id: 'delivery', question: 'deliveryQ', answer: 'lookUpTip' },
  { id: 'refund', question: 'refundQ', answer: 'refundA' },
  { id: 'safety', question: 'fraudQ', answer: 'fraudA' },
]
async function reveal(hash = route.hash) {
  const topic = topics.find(row => '#' + row.id === hash)
  if (!topic) return
  await nextTick()
  const node = document.getElementById(topic.id)
  if (node instanceof HTMLDetailsElement) {
    node.open = true
    node.scrollIntoView({ block: 'start' })
  }
}
defineExpose({ reveal })
watch(() => route.hash, value => reveal(value))
onMounted(reveal)
</script>

<template>
  <section class="ug-questions" aria-labelledby="ug-help-title">
    <h2 id="ug-help-title">{{ t('unigift.questions') }}</h2>
    <div class="ug-faq-list">
      <details v-for="topic in generic ? topics.filter(item => ['delivery', 'refund'].includes(item.id)) : topics" :id="topic.id" :key="topic.id">
        <summary>{{ t(generic && topic.id === 'delivery' ? 'unigift.store.orderGuide' : 'unigift.' + topic.question) }}<Plus :size="20" :stroke-width="1.7" aria-hidden="true" /></summary>
        <div class="ug-answer">
          <p>{{ t('unigift.' + topic.answer) }}</p>
          <a v-if="topic.id === 'redeem'" class="ug-link" href="https://support.apple.com/118242" target="_blank" rel="noopener noreferrer">
            {{ t('unigift.official') }} <ArrowUpRight :size="16" />
          </a>
          <RouterLink v-if="topic.id === 'delivery'" class="ug-link" to="/guest/orders">{{ t('navbar.guestOrders') }}</RouterLink>
          <RouterLink v-if="topic.id === 'refund'" class="ug-link" to="/terms">{{ t('footer.terms') }}</RouterLink>
          <a v-if="topic.id === 'safety'" class="ug-link" href="https://support.apple.com/giftcard" target="_blank" rel="noopener noreferrer">
            {{ t('unigift.appleSupport') }} <ArrowUpRight :size="16" />
          </a>
        </div>
      </details>
    </div>
  </section>
</template>

<style scoped>
.ug-questions { padding-block: clamp(44px, 6vw, 82px) 24px; display: grid; grid-template-columns: 1fr 2.1fr; gap: 28px; }
.ug-questions h2 { font-size: clamp(26px, 2.4vw, 34px); font-weight: 650; line-height: 1.2; letter-spacing: -.045em; padding-top: 14px; }
.ug-faq-list details { border-bottom: 1px solid var(--ug-line); }
.ug-faq-list summary { display: flex; list-style: none; gap: 20px; align-items: center; justify-content: space-between; padding: 20px 0; font-size: 17px; font-weight: 550; }
.ug-faq-list summary::-webkit-details-marker { display: none; }
.ug-faq-list summary svg { flex: none; color: var(--ug-muted); transition: transform .2s ease; }
.ug-faq-list details[open] svg:not(.lucide-arrow-up-right) { transform: rotate(45deg); }
.ug-answer { padding: 0 30px 20px 0; font-size: 15px; color: var(--ug-muted); line-height: 1.85; }
.ug-answer a { margin-top: 8px; }
@media (max-width: 720px) {
  .ug-questions { grid-template-columns: 1fr; gap: 8px; }
  .ug-questions h2 { padding-top: 0; }
  .ug-faq-list summary { font-size: 16px; padding-block: 17px; }
}
</style>
