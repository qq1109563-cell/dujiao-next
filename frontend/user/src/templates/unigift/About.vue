<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowUpRight, Mail, MessageCircle, ReceiptText } from 'lucide-vue-next'
import { useAbout } from '../../composables/useAbout'
import { useFooterConfig } from '../../composables/useFooterConfig'
import { safeLink, supportLink } from './catalog'
import Questions from './components/Questions.vue'
const { t } = useI18n()
const { heroTitle, heroSubtitle, introductionText, servicesTitle, serviceItems, contactTitle, contactText } = useAbout()
const { config, contact, footerLinks } = useFooterConfig()
const email = computed(() => safeLink(contact.value?.email ? 'mailto:' + contact.value.email :
  footerLinks.value.find(link => link.url.startsWith('mailto:'))?.url))
const channels = computed(() => [...new Set([
  supportLink(config.value), safeLink(contact.value?.telegram), safeLink(contact.value?.whatsapp),
])].filter(url => url && url !== email.value))
</script>

<template>
  <div class="ug-wrap ug-help">
    <header>
      <h1>{{ heroTitle || t('unigift.faq') }}</h1>
      <p v-if="heroSubtitle">{{ heroSubtitle }}</p>
    </header>
    <section class="ug-help__body">
      <div>
        <h2 v-if="servicesTitle">{{ servicesTitle }}</h2>
        <p v-if="introductionText">{{ introductionText }}</p>
        <ol>
          <li v-for="(item, i) in serviceItems" :key="i"><span aria-hidden="true">{{ i + 1 }}</span>{{ item }}</li>
        </ol>
      </div>
      <aside>
        <h2>{{ contactTitle || t('unigift.contact') }}</h2>
        <p v-if="contactText">{{ contactText }}</p>
        <RouterLink class="ug-button" to="/guest/orders"><ReceiptText :size="17" />{{ t('navbar.guestOrders') }}</RouterLink>
        <a v-if="email" :href="email"><Mail />{{ email.slice(7) }}<ArrowUpRight /></a>
        <a v-for="url in channels" :key="url" :href="url" target="_blank" rel="noopener noreferrer">
          <MessageCircle />{{ url === contact?.telegram ? t('unigift.telegram') : t('unigift.contact') }}<ArrowUpRight />
        </a>
      </aside>
    </section>
    <Questions />
  </div>
</template>

<style scoped>
.ug-help { padding-top: clamp(32px,5.6vw,74px); }
.ug-help header { margin-bottom: 30px; }
.ug-help h1 { font-size: clamp(32px,3.6vw,50px); line-height: 1.2; font-weight: 645; letter-spacing: -.035em; }
.ug-help h2 { font-size: 22px; font-weight: 620; letter-spacing: -.025em; }
.ug-help p { margin-top: 12px; color: var(--ug-muted); line-height: 1.8; overflow-wrap: anywhere; }
.ug-help__body { display: grid; grid-template-columns: 1.7fr 1fr; gap: 24px; align-items: start; }
.ug-help__body > * { padding: clamp(22px,3.2vw,42px); border-radius: 24px; background: white; min-width: 0; }
.ug-help ol { margin-top: 22px; display: grid; gap: 18px; }
.ug-help li { display: flex; align-items: baseline; gap: 14px; font-size: 15px; line-height: 1.8; overflow-wrap: anywhere; }
.ug-help li span { flex: 0 0 auto; width: 26px; border-radius: 50%; background: #f1f1f6; color: #393940; text-align: center; font: 600 13px/26px system-ui; }
.ug-help aside { font-size: 15px; }
.ug-help aside .ug-button { margin: 22px 0 18px; width: 100%; }
.ug-help aside a:not(.ug-button) { display: flex; align-items: center; gap: 12px; padding-block: 14px; border-top: 1px solid var(--ug-line); overflow-wrap: anywhere; }
.ug-help aside svg { height: 18px; width: 18px; flex: none; }
.ug-help aside a:not(.ug-button) svg:last-child { margin-left: auto; color: var(--ug-muted); }
@media (max-width: 810px) {
  .ug-help__body { grid-template-columns: 1fr; gap: 16px; }
  .ug-help li, .ug-help p { font-size: 15px; }
}
</style>
