<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useHead } from '@unhead/vue'
import { Check, ChevronRight, CircleUserRound, Gift, Globe2, House, LogOut, Menu, ReceiptText, Search, ShoppingBag, X } from 'lucide-vue-next'
import { useAppStore } from '../../../stores/app'
import { useCartStore } from '../../../stores/cart'
import { useUserAuthStore } from '../../../stores/userAuth'
import { useNavConfig } from '../../../composables/useNavConfig'
import { useFooterConfig } from '../../../composables/useFooterConfig'
import { getImageUrl } from '../../../utils/image'
import { appleFace, safeLink } from '../catalog'
import { useStockChecks } from '../useStockWatch'
import '../styles/base.css'
import '../styles/layout.css'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const app = useAppStore()
const cart = useCartStore()
const stock = useStockChecks()
const auth = useUserAuthStore()
const { brandSiteName, brandLogo, brandInitial, currentYear, footerLinks, contact } = useFooterConfig()
const { secondaryNavItems } = useNavConfig()
const items = computed(() => secondaryNavItems.value.filter(item => item.type === 'route' || safeLink(item.path)))
const visibleItems = computed(() => items.value.filter(item => item.path !== '/about'))
const languages = ['zh-CN', 'zh-TW', 'en-US']
const selectLanguage = (code: string) => { app.setLocale(code); closeMenu() }
const orderPath = computed(() => auth.isAuthenticated ? '/me/orders' : '/guest/orders')
const profilePath = computed(() => auth.isAuthenticated ? '/me' : '/auth/login')
const hideDock = computed(() => route.path.startsWith('/auth/') || ['product-detail','cart','checkout','payment'].includes(String(route.name)))
const logoError = ref(false)
const panel = ref<HTMLDialogElement>()
const search = ref<HTMLInputElement>()
const mode = ref<'language' | 'menu' | 'search' | 'account'>('menu')
const phrase = ref('')
const langIndex = computed(() => Math.max(0, languages.indexOf(app.locale)))
const panelTitle = computed(() => t({ language: 'navbar.selectLanguage', search: 'unigift.search', menu: 'unigift.menu', account: 'navbar.personalCenter' }[mode.value]))
const tabs = computed(() => [
  { to: '/', text: t('unigift.home'), icon: House, active: route.name === 'home' },
  { to: '/products', text: t('unigift.cards'), icon: Gift, active: ['category-products','products'].includes(String(route.name)) },
  { to: orderPath.value, text: t('unigift.lookup'), icon: ReceiptText, active: /^(guest-order|order-detail|personal-center-orders)/.test(String(route.name)) },
  { to: profilePath.value, text: t('unigift.my'), icon: CircleUserRound, active: route.path.startsWith('/me') && route.path !== '/me/orders' },
])

function closeMenu() { panel.value?.close() }
async function openMenu(next: typeof mode.value) {
  mode.value = next
  if (next === 'search') phrase.value = typeof route.query.q === 'string' ? route.query.q : ''
  await nextTick()
  if (!panel.value?.open) panel.value?.showModal()
  else panel.value.querySelector<HTMLButtonElement>('.ug-dialog__heading button')?.focus()
  if (next === 'search') search.value?.focus()
}
function findCards() {
  const q = phrase.value.trim()
  closeMenu()
  void router.push({ path: '/products', query: q ? { q } : {} })
}
watch(() => route.fullPath, closeMenu)
onBeforeUnmount(closeMenu)
const appIcon = computed(() => brandLogo.value || getImageUrl(app.config?.brand?.site_icon) || '/dj.svg')
useHead({
  meta: () => [
    ...(/^\/(?:auth|cart|checkout|pay|me|guest|orders|recharge-orders)(?:\/|$)/.test(route.path)
      ? [{ name: 'robots', content: 'noindex,nofollow' }] : []),
    { name: 'theme-color', content: '#ffffff' },
    { name: 'apple-mobile-web-app-capable', content: 'yes' },
    { name: 'apple-mobile-web-app-title', content: brandSiteName.value },
    { name: 'mobile-web-app-capable', content: 'yes' },
  ],
  link: () => [{ rel: 'apple-touch-icon', href: appIcon.value }],
})
</script>

<template>
  <div class="unigift" :class="['ug-route-' + String(route.name), { 'ug-has-dock': !hideDock }]">
    <a class="ug-skip" href="#ug-main">{{ t('unigift.jump') }}</a>
    <header class="ug-header">
      <div class="ug-wrap ug-header__in">
        <RouterLink to="/" class="ug-logo">
          <img v-if="brandLogo && !logoError" :src="brandLogo" alt="" width="32" height="32" @error="logoError = true" />
          <span v-else class="ug-initial">{{ brandInitial }}</span>
          <span>{{ brandSiteName }}</span>
        </RouterLink>
        <nav class="ug-desktop-nav" :aria-label="t('unigift.main')">
          <RouterLink to="/" exact-active-class="is-here">{{ t('nav.home') }}</RouterLink>
          <RouterLink to="/products" :class="{ 'is-here': route.path.startsWith('/products') || route.name === 'category-products' }">{{ t('unigift.cards') }}</RouterLink>
          <RouterLink to="/about" active-class="is-here">{{ t('unigift.faq') }}</RouterLink>
          <RouterLink :to="orderPath" active-class="is-here">{{ t('unigift.orderLookup') }}</RouterLink>
        </nav>
        <div class="ug-tools">
          <button type="button" class="ug-icon" :aria-label="t('unigift.search')" @click="openMenu('search')"><Search /></button>
          <button type="button" class="ug-icon ug-language" :aria-label="t('navbar.selectLanguage')" @click="openMenu('language')"><Globe2 /></button>
          <RouterLink to="/cart" class="ug-icon ug-bag" :aria-label="t('navbar.cart') + ' ' + cart.totalItems">
            <ShoppingBag /><span v-if="cart.totalItems">{{ cart.totalItems > 99 ? '99+' : cart.totalItems }}</span>
          </RouterLink>
          <button v-if="auth.isAuthenticated" type="button" class="ug-login" @click="openMenu('account')">{{ t('unigift.my') }}</button>
          <RouterLink v-else :to="profilePath" class="ug-login">{{ t('navbar.login') }}</RouterLink>
          <button type="button" class="ug-icon ug-menu-toggle" :aria-label="t('unigift.menu')" @click="openMenu('menu')"><Menu /></button>
        </div>
      </div>
    </header>
    <div v-if="stock.arrivals.length && ['home','product-detail','products','category-products'].includes(String(route.name))" class="ug-arrivals" role="status">
      <div v-for="item in stock.arrivals" :key="item.slug" class="ug-wrap">
        <a :href="router.resolve({ name: 'product-detail', params: { slug: item.slug } }).href">
          {{ t('unigift.arrived', { n: appleFace(item) }) }}<ChevronRight :size="16" />
        </a>
        <button type="button" :aria-label="t('unigift.forget')" class="ug-icon" @click="stock.toggle(item.slug)"><X /></button>
      </div>
    </div>
    <main id="ug-main" tabindex="-1" class="ug-main"><slot /></main>
    <footer class="ug-footer">
      <div class="ug-wrap">
        <div class="ug-footer__top">
          <div><strong>{{ brandSiteName }}</strong><p>{{ t('unigift.independent') }}</p></div>
          <div class="ug-footer__links">
            <RouterLink to="/guest/orders">{{ t('navbar.guestOrders') }}</RouterLink>
            <RouterLink to="/about">{{ t('unigift.faq') }}</RouterLink>
            <template v-for="item in visibleItems" :key="item.key">
              <RouterLink v-if="item.type === 'route'" :to="item.path" :target="item.target">{{ item.label }}</RouterLink>
              <a v-else-if="!footerLinks.some(link => link.url === item.path)" :href="item.path" :target="item.target" rel="noopener noreferrer">{{ item.label }}</a>
            </template>
            <a v-if="safeLink(contact?.telegram)" :href="safeLink(contact?.telegram)" target="_blank" rel="noopener noreferrer">{{ t('unigift.telegram') }}</a>
            <template v-for="link in footerLinks" :key="link.url">
              <a v-if="safeLink(link.url)" :href="safeLink(link.url)" rel="noopener noreferrer">{{ link.name }}</a>
              <RouterLink v-else-if="/^\/(?![/\\])/.test(link.url)" :to="link.url">{{ link.name }}</RouterLink>
            </template>
          </div>
        </div>
        <div class="ug-footer__base"><span>© {{ currentYear }} {{ brandSiteName }}</span>
          <RouterLink to="/privacy">{{ t('footer.privacy') }}</RouterLink><RouterLink to="/terms">{{ t('footer.terms') }}</RouterLink>
          <button type="button" @click="openMenu('language')"><Globe2 :size="14" />{{ t('unigift.langNames.' + langIndex) }}</button>
        </div>
      </div>
    </footer>
    <nav v-if="!hideDock" class="ug-dock" :aria-label="t('unigift.main')">
      <RouterLink v-for="tab in tabs" :key="tab.to" :to="tab.to" :class="{ 'is-here': tab.active }">
        <component :is="tab.icon" :size="21" :stroke-width="tab.active ? 2.1 : 1.65" />{{ tab.text }}
      </RouterLink>
    </nav>
    <dialog ref="panel" class="ug-dialog" aria-labelledby="ug-dialog-label" @click.self="closeMenu">
      <section>
        <div class="ug-dialog__heading"><h2 id="ug-dialog-label">{{ panelTitle }}</h2>
          <button type="button" class="ug-icon" :aria-label="t('unigift.dismiss')" @click="closeMenu"><X /></button>
        </div>
        <form v-if="mode === 'search'" role="search" class="ug-find" @submit.prevent="findCards">
          <input ref="search" v-model="phrase" type="search" :placeholder="t('products.searchPlaceholder')" :aria-label="t('unigift.search')" maxlength="128" />
          <button type="submit" class="ug-button">{{ t('unigift.send') }}</button>
        </form>
        <div v-else-if="mode === 'language'" class="ug-dialog__links">
          <button v-for="(code, i) in languages" :key="code" type="button" :lang="code" :aria-pressed="app.locale === code" @click="selectLanguage(code)">
            {{ t('unigift.langNames.' + i) }}<Check v-if="app.locale === code" :size="19" />
          </button>
        </div>
        <div v-else-if="mode === 'account'" class="ug-dialog__links" @click="closeMenu">
          <RouterLink to="/me">{{ t('navbar.personalCenter') }}<CircleUserRound /></RouterLink>
          <RouterLink to="/me/orders">{{ t('personalCenter.tabs.orders') }}<ReceiptText /></RouterLink>
          <RouterLink to="/guest/orders">{{ t('navbar.guestOrders') }}<ChevronRight /></RouterLink>
          <button type="button" @click="auth.logout('/')">{{ t('navbar.logout') }}<LogOut /></button>
        </div>
        <div v-else class="ug-dialog__links" @click="closeMenu">
          <RouterLink v-for="tab in tabs" :key="tab.to" :to="tab.to">{{ tab.text }}<ChevronRight /></RouterLink>
          <RouterLink to="/about">{{ t('unigift.faq') }}<ChevronRight /></RouterLink>
          <template v-for="item in visibleItems" :key="item.key">
            <RouterLink v-if="item.type === 'route'" :to="item.path" :target="item.target">{{ item.label }}<ChevronRight /></RouterLink>
            <a v-else :href="item.path" :target="item.target" rel="noopener noreferrer">{{ item.label }}<ChevronRight /></a>
          </template>
          <button type="button" @click.stop="openMenu('language')">{{ t('navbar.selectLanguage') }}<Globe2 /></button>
          <button v-if="auth.isAuthenticated" type="button" @click="auth.logout('/')">{{ t('navbar.logout') }}<LogOut /></button>
        </div>
      </section>
    </dialog>
  </div>
</template>
