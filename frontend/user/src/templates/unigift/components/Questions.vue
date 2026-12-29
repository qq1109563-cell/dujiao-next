<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ArrowUpRight, Plus } from 'lucide-vue-next'
import { useAppStore } from '../../../stores/app'
import { useUserAuthStore } from '../../../stores/userAuth'
import { supportLink } from '../catalog'

const props = defineProps<{ generic?: boolean; panel?: boolean; hasSupport?: boolean }>()
const emit = defineEmits<{ contact: [] }>()
const { t } = useI18n()
const route = useRoute()
const app = useAppStore()
const auth = useUserAuthStore()
const showContact = computed(() => props.panel ? props.hasSupport : !!supportLink(app.config))
const list = ref<HTMLElement>()
let revealingNode: HTMLDetailsElement | undefined
const topics = [
  { id: 'region', question: 'helpExtra.regionQ', steps: ['regionStart', 'regionAccount', 'regionCheck'] },
  { id: 'delivery', question: 'deliveryQ', answer: 'lookUpTip' },
  { id: 'redeem', question: 'redeem', steps: ['redeemStart', 'redeemCode', 'redeemFinish'] },
  { id: 'refund', question: 'refundQ', answer: 'refundA' },
  { id: 'safety', question: 'fraudQ', answer: 'fraudA' },
]
const visibleTopics = computed(() => props.generic ? topics.filter(item => ['delivery', 'refund'].includes(item.id)) : topics)

async function reveal(hash = route.hash, options: { scroll?: boolean } = {}) {
  const topic = visibleTopics.value.find(row => '#' + row.id === hash)
  if (!topic) return
  const node = list.value?.querySelector<HTMLDetailsElement>('#' + topic.id)
  if (!node) return
  const trigger = document.activeElement
  if (!node.open) {
    revealingNode = node
    node.open = true
  } else {
    revealingNode = undefined
  }
  await nextTick()
  if (route.hash !== hash || !node.isConnected || !node.open) return
  if (options.scroll) node.scrollIntoView({ block: 'start' })
  // Chromium can reset focus after same-document fragment navigation.
  requestAnimationFrame(() => {
    if (route.hash !== hash || !node.isConnected || !node.open) return
    if (document.activeElement === document.body || document.activeElement === trigger) {
      node.querySelector('summary')?.focus({ preventScroll: true })
    }
  })
}
function fitAnswer(event: Event) {
  const row = event.currentTarget as HTMLDetailsElement
  if (revealingNode === row) {
    revealingNode = undefined
    return
  }
  // Scroll only when the expanded answer would fall behind the header or dock.
  if (row.open) row.scrollIntoView({ block: 'nearest' })
}
function closeAnswer(event: KeyboardEvent) {
  const summary = event.currentTarget as HTMLElement
  const row = summary.parentElement as HTMLDetailsElement | null
  if (!row?.open) return
  row.open = false
  summary.focus({ preventScroll: true })
}
defineExpose({ reveal: (hash: string) => reveal(hash, { scroll: true }) })
watch(() => route.hash, value => { void reveal(value) }, { flush: 'post' })
onMounted(() => { void reveal(route.hash) })
</script>

<template>
  <section class="ug-questions" :class="{ 'ug-questions--panel': panel }" aria-labelledby="ug-help-title">
    <h2 id="ug-help-title">{{ t('unigift.questions') }}</h2>
    <div ref="list" class="ug-faq-list">
      <details v-for="topic in visibleTopics" :id="topic.id" :key="topic.id" @toggle="fitAnswer">
        <summary @keydown.esc.prevent="closeAnswer">
          {{ t(generic && topic.id === 'delivery' ? 'unigift.store.orderGuide' : 'unigift.' + topic.question) }}
          <Plus :size="20" :stroke-width="1.7" aria-hidden="true" />
        </summary>
        <div class="ug-answer">
          <ol v-if="topic.steps">
            <li v-for="step in topic.steps" :key="step">{{ t('unigift.helpExtra.' + step) }}</li>
          </ol>
          <template v-else>
            <p v-if="topic.id === 'delivery' && !generic">{{ t('unigift.helpExtra.delivery', { show: t('unigift.orders.show') }) }}</p>
            <p>{{ t('unigift.' + topic.answer) }}</p>
          </template>
          <div v-if="topic.id !== 'region'" class="ug-answer__actions">
            <a v-if="topic.id === 'redeem'" class="ug-link" href="https://support.apple.com/118242" target="_blank" rel="noopener noreferrer">
              {{ t('unigift.official') }} <ArrowUpRight :size="16" aria-hidden="true" />
            </a>
            <template v-else-if="topic.id === 'delivery'">
              <RouterLink class="ug-link" to="/guest/orders">{{ t('navbar.guestOrders') }}</RouterLink>
              <RouterLink class="ug-link" to="/me/orders">{{ t('personalCenter.tabs.orders') }}</RouterLink>
            </template>
            <template v-else-if="topic.id === 'refund'">
              <RouterLink class="ug-link" :to="auth.isAuthenticated ? '/me/orders' : '/guest/orders'">{{ t('unigift.orderLookup') }}</RouterLink>
              <RouterLink v-if="showContact" class="ug-link" to="/about#contact" @click="emit('contact')">{{ t('unigift.contact') }}</RouterLink>
              <RouterLink class="ug-link" to="/terms">{{ t('footer.terms') }}</RouterLink>
            </template>
            <a v-else-if="topic.id === 'safety'" class="ug-link" href="https://support.apple.com/giftcard" target="_blank" rel="noopener noreferrer">
              {{ t('unigift.appleSupport') }} <ArrowUpRight :size="16" aria-hidden="true" />
            </a>
          </div>
        </div>
      </details>
    </div>
  </section>
</template>

<style scoped>
.ug-questions { padding-block: clamp(44px, 6vw, 82px) 24px; display: grid; grid-template-columns: 1fr 2.1fr; gap: 28px; }
.ug-questions h2 { font-size: clamp(26px, 2.4vw, 34px); font-weight: 650; line-height: 1.2; letter-spacing: -.045em; padding-top: 14px; }
.ug-faq-list details { border-bottom: 1px solid var(--ug-line); scroll-margin-top: calc(var(--ug-header) + env(safe-area-inset-top, 0px) + 12px); }
.ug-faq-list summary { display: flex; list-style: none; gap: 18px; align-items: center; justify-content: space-between; padding: 20px 0; font-size: 17px; font-weight: 550; cursor: pointer; }
.ug-faq-list summary::-webkit-details-marker { display: none; }
.ug-faq-list summary svg { flex: none; color: var(--ug-muted); transition: transform .2s ease; }
.ug-faq-list details[open] summary svg { transform: rotate(45deg); color: var(--ug-accent); }
.ug-answer { padding: 0 28px 18px 0; font-size: 15px; color: var(--ug-muted); line-height: 1.7; text-wrap: pretty; }
.ug-answer ol { padding-left: 21px; list-style: decimal; }
.ug-answer li { padding-left: 5px; }
.ug-answer li::marker { font-weight: 600; color: var(--ug-text); }
.ug-answer li + li, .ug-answer p + p { margin-top: 7px; }
.ug-answer__actions { display: flex; flex-wrap: wrap; gap: 0 20px; margin: 6px 0 -8px; }
.ug-answer__actions a { min-height: 44px; }
.ug-answer__actions svg { flex: none; }
.ug-questions--panel { display: block; padding: 0; min-width: 0; }
.ug-questions--panel h2 { padding: 0 0 4px; font-size: 22px; letter-spacing: -.025em; }
.ug-questions--panel details:last-child { border: 0; }
.ug-questions--panel .ug-faq-list { margin-bottom: -12px; }
@media (max-width: 720px) {
  .ug-questions { grid-template-columns: 1fr; gap: 8px; }
  .ug-questions h2 { padding-top: 0; }
  .ug-faq-list summary { font-size: 16px; padding-block: 17px; gap: 12px; }
  .ug-answer { padding-right: 0; }
}
</style>
