<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { ArrowUpRight, Check, Copy, House, Mail, MessageCircle, ReceiptText } from 'lucide-vue-next'
import { useAbout } from '../../composables/useAbout'
import { useFooterConfig } from '../../composables/useFooterConfig'
import { useUserAuthStore } from '../../stores/userAuth'
import { safeLink, supportLink } from './catalog'
import Questions from './components/Questions.vue'

const { t } = useI18n()
const route = useRoute()
const auth = useUserAuthStore()
const {
  heroTitle, heroSubtitle, introductionText, servicesTitle, serviceItems,
  contactTitle, contactText, hasIntroduction, hasServices,
} = useAbout()
const { config, contact, footerLinks } = useFooterConfig()
const email = computed(() => safeLink(contact.value?.email ? 'mailto:' + contact.value.email : '') ||
  safeLink(footerLinks.value.find(link => /^mailto:/i.test(link.url) && safeLink(link.url))?.url))
const channels = computed(() => {
  const telegram = safeLink(contact.value?.telegram)
  const whatsapp = safeLink(contact.value?.whatsapp)
  return [...new Set([supportLink(config.value), telegram, whatsapp])]
    .filter(url => url && url !== email.value)
    .map(url => ({
      url,
      label: url === telegram ? t('unigift.telegram')
        : url === whatsapp ? t('personalCenter.reseller.siteConfig.fields.whatsapp') : t('unigift.contact'),
    }))
})
const hasSupport = computed(() => !!(contactText.value || email.value || channels.value.length))
const support = ref<HTMLElement>()
const manual = ref<HTMLInputElement>()
const copied = ref(false)
const failed = ref(false)
const copying = ref(false)
let timer: number | undefined

async function copyAddress() {
  const value = email.value
  if (!value || copying.value) return
  copying.value = true
  window.clearTimeout(timer)
  copied.value = failed.value = false
  try {
    await navigator.clipboard.writeText(value.slice(7))
    if (!support.value || email.value !== value) return
    copied.value = true
    timer = window.setTimeout(() => { copied.value = false }, 2500)
  } catch {
    if (!support.value || email.value !== value) return
    failed.value = true
    await nextTick()
    manual.value?.focus()
    manual.value?.select()
  } finally {
    copying.value = false
  }
}
function focusSupport(scroll = true) {
  if (route.hash !== '#contact') return
  support.value?.focus({ preventScroll: true })
  if (scroll) support.value?.scrollIntoView({ block: 'start' })
}
watch([() => route.hash, hasSupport], ([hash, support], previous) => {
  if (hash !== '#contact') return
  const becameAvailable = support && !previous?.[1]
  void nextTick(() => focusSupport(becameAvailable))
}, { flush: 'post' })
onMounted(() => focusSupport(false))
onBeforeUnmount(() => window.clearTimeout(timer))
</script>

<template>
  <div class="ug-wrap ug-help">
    <header>
      <div>
        <h1>{{ heroTitle || t('unigift.faq') }}</h1>
        <p v-if="heroSubtitle">{{ heroSubtitle }}</p>
      </div>
      <div class="ug-help__actions">
        <RouterLink class="ug-button ug-button--quiet" to="/">
          <House :size="17" aria-hidden="true" />{{ t('unigift.home') }}
        </RouterLink>
        <RouterLink class="ug-button" :to="auth.isAuthenticated ? '/me/orders' : '/guest/orders'">
          <ReceiptText :size="17" aria-hidden="true" />{{ t(auth.isAuthenticated ? 'personalCenter.tabs.orders' : 'navbar.guestOrders') }}
        </RouterLink>
        <RouterLink v-if="hasSupport" class="ug-button ug-button--quiet" to="/about#contact" aria-controls="contact" @click="focusSupport(true)">
          <MessageCircle :size="17" aria-hidden="true" />{{ t('unigift.contact') }}
        </RouterLink>
      </div>
    </header>
    <div class="ug-help__body" :class="{ 'ug-help__body--single': !hasSupport }">
      <Questions panel :has-support="hasSupport" @contact="focusSupport" />
      <aside v-if="hasSupport" id="contact" ref="support" tabindex="-1" aria-labelledby="ug-contact-title">
        <h2 id="ug-contact-title">{{ contactTitle || t('unigift.contact') }}</h2>
        <p v-if="contactText">{{ contactText }}</p>
        <div v-if="email" class="ug-help__mail">
          <a :href="email"><Mail aria-hidden="true" /><span>{{ email.slice(7) }}</span></a>
          <button type="button" class="ug-icon" :aria-busy="copying" :aria-label="t('unigift.helpExtra.copyEmail')"
            :title="t('unigift.helpExtra.copyEmail')" @click="copyAddress">
            <component :is="copied ? Check : Copy" aria-hidden="true" />
          </button>
        </div>
        <div role="status" class="ug-help__status">{{ copied ? t('unigift.helpExtra.emailCopied') : '' }}</div>
        <label v-if="failed" class="ug-help__manual">
          {{ t('unigift.helpExtra.copyManually') }}
          <input ref="manual" :value="email.slice(7)" readonly dir="ltr" @click="manual?.select()" />
        </label>
        <a v-for="{ url, label } in channels" :key="url" :href="url" target="_blank" rel="noopener noreferrer">
          <MessageCircle aria-hidden="true" />
          {{ label }}
          <ArrowUpRight aria-hidden="true" />
        </a>
      </aside>
    </div>
    <section v-if="hasIntroduction || hasServices" class="ug-help__guide">
      <div>
        <h2 v-if="servicesTitle">{{ servicesTitle }}</h2>
        <p v-if="introductionText">{{ introductionText }}</p>
      </div>
      <ol v-if="serviceItems.length">
        <li v-for="(item, i) in serviceItems" :key="i"><span aria-hidden="true">{{ i + 1 }}</span>{{ item }}</li>
      </ol>
    </section>
  </div>
</template>

<style scoped>
.ug-help { padding-block: clamp(32px, 4.5vw, 60px) 20px; overflow-wrap: anywhere; }
.ug-help header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 22px; margin-bottom: 30px; }
.ug-help h1 { font-size: clamp(32px,3.6vw,50px); line-height: 1.2; font-weight: 645; letter-spacing: -.035em; }
.ug-help h2 { font-size: 22px; font-weight: 620; letter-spacing: -.025em; }
.ug-help p { margin-top: 10px; color: var(--ug-muted); line-height: 1.75; }
.ug-help__actions { display: flex; flex-wrap: wrap; gap: 10px; }
.ug-help__actions svg { flex: none; }
.ug-help__body { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); gap: 24px; align-items: start; }
.ug-help__body--single { grid-template-columns: 1fr; }
.ug-help__body > * { padding: clamp(22px, 2.8vw, 36px); border-radius: 24px; background: var(--ug-surface); min-width: 0; }
.ug-help aside { font-size: 15px; }
.ug-help aside p { margin-bottom: 20px; }
.ug-help aside a { display: flex; align-items: center; gap: 12px; min-height: 48px; padding-block: 12px; }
.ug-help aside a:hover { color: var(--ug-accent); }
.ug-help aside svg { height: 18px; width: 18px; flex: none; }
.ug-help aside > a, .ug-help__mail { border-top: 1px solid var(--ug-line); }
.ug-help aside > a svg:last-child { margin-left: auto; color: var(--ug-muted); }
.ug-help__mail { display: flex; align-items: center; gap: 8px; }
.ug-help__mail a { flex: 1; min-width: 0; }
.ug-help__mail button { margin-right: -12px; border-radius: 50%; color: var(--ug-muted); }
.ug-help__status, .ug-help__manual { font-size: 14px; color: var(--ug-muted); }
.ug-help__status:not(:empty), .ug-help__manual { display: block; padding-bottom: 12px; }
.ug-help__manual input { display: block; width: 100%; margin-top: 4px; min-height: 44px; font-size: 16px; border-radius: 10px; padding-inline: 10px; background: var(--ug-bg); color: var(--ug-text); }
.ug-help__guide { display: grid; grid-template-columns: 1fr 1.7fr; gap: 6%; margin-top: clamp(36px, 4vw, 60px); padding-top: clamp(24px, 3.5vw, 44px); border-top: 1px solid var(--ug-line); }
.ug-help__guide p, .ug-help li { font-size: 15px; }
.ug-help ol { display: grid; gap: 15px; }
.ug-help li { display: flex; align-items: baseline; gap: 12px; line-height: 1.75; }
.ug-help li span { flex: none; width: 25px; border-radius: 50%; background: #e8e8ed; color: #393940; text-align: center; font: 600 13px/25px system-ui; }
@media (max-width: 810px) {
  .ug-help header { margin-bottom: 22px; gap: 18px; }
  .ug-help p { font-size: 15px; }
  .ug-help__body, .ug-help__guide { grid-template-columns: minmax(0, 1fr); gap: 18px; }
  .ug-help__actions { width: 100%; }
  .ug-help__actions .ug-button { flex: 1; padding-inline: 10px; font-size: 14px; }
}
@media (max-width: 359px) {
  .ug-help__body > * { padding: 19px; }
  .ug-help__actions .ug-button { gap: 6px; padding-inline: 8px; }
}
</style>
