<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useHead } from '@unhead/vue'
import { Bell, Check, ChevronRight, CircleUserRound, LayoutGrid, Globe2, House, LogOut, Menu, ReceiptText, Search, ShoppingBag, X } from 'lucide-vue-next'
import ProductSearch from '../components/ProductSearch.vue'
import mxsMark from '../art/mxs.svg'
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
const hideDock = computed(() => !route.name || route.path.startsWith('/auth/') || ['product-detail','cart','checkout','payment','order-detail','guest-order-detail','recharge-order-detail'].includes(String(route.name)))
const logoError = ref(false)
const panel = ref<HTMLDialogElement>()
const scrolled = ref(false)
function updateScroll() { scrolled.value = window.scrollY > 10 }
onMounted(() => {
  updateScroll()
  window.addEventListener('scroll', updateScroll, { passive: true })
})
onBeforeUnmount(() => window.removeEventListener('scroll', updateScroll))
const search = ref<InstanceType<typeof ProductSearch>>()
const searchOpen = ref(false)
const mode = ref<'language' | 'menu' | 'search' | 'account' | 'watches'>('menu')
const phrase = computed(() => typeof route.query.q === 'string' ? route.query.q : '')
const langIndex = computed(() => Math.max(0, languages.indexOf(app.locale)))
const panelTitle = computed(() => t({ language: 'navbar.selectLanguage', search: 'unigift.search', menu: 'unigift.menu', account: 'navbar.personalCenter', watches: 'unigift.store.alerts' }[mode.value]))
const productsActive = computed(() => route.path.startsWith('/products') || route.name === 'category-products')
const ordersActive = computed(() => /^(guest-orders|guest-order-detail|order-detail|recharge-order-detail|personal-center-orders)$/.test(String(route.name)))
const accountActive = computed(() => route.path.startsWith('/me') && !ordersActive.value)
const tabs = computed(() => [
  { to: '/', text: t('unigift.home'), icon: House, active: route.name === 'home' },
  { to: '/products', text: t('unigift.store.products'), icon: LayoutGrid, active: productsActive.value },
  { to: orderPath.value, text: t('unigift.lookup'), icon: ReceiptText, active: ordersActive.value },
  { to: profilePath.value, text: t('unigift.my'), icon: CircleUserRound, active: accountActive.value },
])

let trigger: HTMLElement | null = null
let openedAt = ''
function closeMenu() { panel.value?.close() }
async function onClose() {
  if (panel.value?.open) return
  searchOpen.value = false
  const target = trigger
  const origin = openedAt
  trigger = null
  // WebKit dispatches close while focus is still on the hidden search field.
  await nextTick()
  if (!panel.value || panel.value.open || route.fullPath !== origin) return
  if (document.activeElement !== document.body && !panel.value.contains(document.activeElement)) return
  const candidates = [target, ...Array.from(document.querySelectorAll<HTMLElement>('.ug-tools button, .ug-tools a'))]
  const button = candidates.find(candidate => candidate?.isConnected && candidate.getClientRects().length)
  button?.focus({ preventScroll: true })
}
async function openMenu(next: typeof mode.value, event: MouseEvent) {
  if (!panel.value?.open) {
    trigger = event.currentTarget as HTMLElement
    openedAt = route.fullPath
  }
  mode.value = next
  searchOpen.value = next === 'search'
  await nextTick()
  if (!panel.value?.open) panel.value?.showModal()
  if (next !== 'search') panel.value?.querySelector<HTMLButtonElement>('.ug-dialog__heading button')?.focus()
  if (next === 'search') search.value?.focus()
}
watch(() => route.fullPath, closeMenu)
onBeforeUnmount(closeMenu)
// Only replace the old bundled artwork. A new logo uploaded by the merchant wins.
const useMark = computed(() => brandSiteName.value === 'MXS Store' && /[/]store[/]unigift-192[.]png$/.test(brandLogo.value))
const shopLogo = computed(() => useMark.value ? mxsMark : brandLogo.value)
const useBrandIcon = computed(() => useMark.value && app.config?.brand?.site_icon?.endsWith('/store/unigift-64.png'))
const appIcon = computed(() => useBrandIcon.value ? '/mxs/touch.png' : shopLogo.value || getImageUrl(app.config?.brand?.site_icon) || '/dj.svg')
watch(shopLogo, () => { logoError.value = false })
useHead({
  meta: () => [
    { name: 'theme-color', content: '#ffffff' },
    { name: 'apple-mobile-web-app-capable', content: 'yes' },
    { name: 'apple-mobile-web-app-title', content: brandSiteName.value },
    { name: 'mobile-web-app-capable', content: 'yes' },
  ],
  link: () => [
    { rel: 'apple-touch-icon', href: appIcon.value },
    ...(useBrandIcon.value && window.location.protocol !== 'file:'
      ? [{ key: 'favicon', rel: 'icon', href: mxsMark }, { rel: 'manifest', href: '/mxs/store.webmanifest' }] : []),
  ],
})
</script>

<template>
  <div class="unigift" :class="['ug-route-' + String(route.name), { 'ug-has-dock': !hideDock }]">
    <a class="ug-skip" href="#ug-main">{{ t('unigift.jump') }}</a>
    <header class="ug-header" :class="{ 'ug-header--scrolled': scrolled }">
      <div class="ug-wrap ug-header__in">
        <RouterLink to="/" class="ug-logo">
          <img v-if="shopLogo && !logoError" :src="shopLogo" alt="" width="32" height="32" @error="logoError = true" />
          <span v-else class="ug-initial">{{ brandInitial }}</span>
          <span>{{ brandSiteName }}</span>
        </RouterLink>
        <nav class="ug-desktop-nav" :aria-label="t('unigift.main')">
          <RouterLink to="/" :class="{ 'is-here': route.name === 'home' }" :aria-current="route.name === 'home' ? 'page' : undefined">{{ t('nav.home') }}</RouterLink>
          <RouterLink to="/products" :class="{ 'is-here': productsActive }" :aria-current="productsActive ? 'page' : undefined">{{ t('unigift.all') }}</RouterLink>
          <RouterLink to="/about" :class="{ 'is-here': route.name === 'about' }" :aria-current="route.name === 'about' ? 'page' : undefined">{{ t('unigift.faq') }}</RouterLink>
          <RouterLink :to="orderPath" :class="{ 'is-here': ordersActive }" :aria-current="ordersActive ? 'page' : undefined">{{ t('unigift.orderLookup') }}</RouterLink>
        </nav>
        <div class="ug-tools">
          <button type="button" class="ug-icon ug-quicksearch" aria-haspopup="dialog" :aria-label="t('unigift.search')" @click="openMenu('search', $event)"><Search /><span>{{ t('unigift.search') }}</span></button>
          <button type="button" class="ug-icon ug-language" :aria-label="t('navbar.selectLanguage')" @click="openMenu('language', $event)"><Globe2 /></button>
          <button v-if="stock.watched.length" type="button" class="ug-icon ug-watchlist" :aria-label="t('unigift.store.alertCount', { count: stock.watched.length })" @click="openMenu('watches', $event)">
            <Bell /><span v-if="stock.arrivals.length" />
          </button>
          <RouterLink to="/cart" class="ug-icon ug-bag" :aria-label="t('navbar.cart') + ' ' + cart.totalItems">
            <ShoppingBag /><span v-if="cart.totalItems">{{ cart.totalItems > 99 ? '99+' : cart.totalItems }}</span>
          </RouterLink>
          <button v-if="auth.isAuthenticated" type="button" class="ug-login" @click="openMenu('account', $event)">{{ t('unigift.my') }}</button>
          <RouterLink v-else :to="profilePath" class="ug-login">{{ t('navbar.login') }}</RouterLink>
          <button type="button" class="ug-icon ug-menu-toggle" :aria-label="t('unigift.menu')" @click="openMenu('menu', $event)"><Menu /></button>
        </div>
      </div>
    </header>
    <div v-if="stock.arrivals.length && ['home','product-detail','products','category-products'].includes(String(route.name))" class="ug-arrivals" role="status">
      <div v-if="stock.arrivals.length > 1" class="ug-wrap">
        <button class="ug-arrival-summary" type="button" aria-haspopup="dialog" @click="openMenu('watches', $event)">
          <Bell :size="16" aria-hidden="true" />{{ t('unigift.store.arrivalCount', { count: stock.arrivals.length }) }}<ChevronRight :size="16" aria-hidden="true" />
        </button>
      </div>
      <div v-for="item in stock.arrivals" v-else :key="item.slug" class="ug-wrap">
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
          <div><strong>{{ brandSiteName }}</strong><p>{{ t('unigift.store.independent') }}</p></div>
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
          <button type="button" @click="openMenu('language', $event)"><Globe2 :size="14" />{{ t('unigift.langNames.' + langIndex) }}</button>
        </div>
      </div>
    </footer>
    <nav v-if="!hideDock" class="ug-dock" :aria-label="t('unigift.main')">
      <RouterLink v-for="tab in tabs" :key="tab.to" :to="tab.to" :class="{ 'is-here': tab.active }" :aria-current="tab.active ? 'page' : undefined">
        <component :is="tab.icon" :size="21" :stroke-width="tab.active ? 2.1 : 1.65" />{{ tab.text }}
      </RouterLink>
    </nav>
    <dialog ref="panel" class="ug-dialog" aria-labelledby="ug-dialog-label" @click.self="closeMenu" @cancel.prevent="closeMenu" @close="onClose">
      <section>
        <div class="ug-dialog__heading"><h2 id="ug-dialog-label">{{ panelTitle }}</h2>
          <button type="button" class="ug-icon" :aria-label="t('unigift.dismiss')" @click="closeMenu"><X /></button>
        </div>
        <ProductSearch v-if="mode === 'search' && searchOpen" ref="search" :initial="phrase" @close="closeMenu" />
        <div v-else-if="mode === 'watches'" class="ug-notifications">
          <p>{{ t(!stock.watched.length ? 'unigift.store.noAlerts' : stock.sessionOnly ? 'unigift.temporary' : 'unigift.watchInfo') }}</p>
          <section v-if="stock.watched.length && (stock.status === 'failed' || stock.status === 'offline')" class="ug-stock-warning" role="status">
            <span>{{ t(stock.status === 'offline' ? 'unigift.store.offline' : 'unigift.store.checkFailed') }}</span>
            <button v-if="stock.status === 'failed'" type="button" class="ug-link" @click="stock.retry()">{{ t('errorBoundary.retry') }}</button>
          </section>
          <div v-for="slug in stock.watched" :key="slug">
            <RouterLink :to="{ name: 'product-detail', params: { slug } }" @click="closeMenu">
              <span>{{ t('unigift.apple') }} · US${{ appleFace({ slug }) }}</span>
              <small v-if="stock.arrivals.some(item => item.slug === slug)">{{ t('unigift.available') }}</small>
              <small v-else-if="stock.status === 'ready'" class="ug-watch-state">{{ t(stock.latest.some(item => item.slug === slug) ? 'unigift.store.waiting' : 'unigift.store.notListed') }}</small>
              <ChevronRight :size="16" />
            </RouterLink>
            <button class="ug-icon" type="button" :aria-label="t('unigift.store.removeAlert', { amount: appleFace({ slug }) })" @click="stock.toggle(slug)"><X /></button>
          </div>
          <RouterLink v-if="!stock.watched.length" to="/products" class="ug-link" @click="closeMenu">{{ t('unigift.all') }}</RouterLink>
        </div>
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
        <div v-else-if="mode === 'menu'" class="ug-dialog__links" @click="closeMenu">
          <RouterLink v-for="tab in tabs" :key="tab.to" :to="tab.to">{{ tab.text }}<ChevronRight /></RouterLink>
          <RouterLink to="/about">{{ t('unigift.faq') }}<ChevronRight /></RouterLink>
          <template v-for="item in visibleItems" :key="item.key">
            <RouterLink v-if="item.type === 'route'" :to="item.path" :target="item.target">{{ item.label }}<ChevronRight /></RouterLink>
            <a v-else :href="item.path" :target="item.target" rel="noopener noreferrer">{{ item.label }}<ChevronRight /></a>
          </template>
          <button type="button" @click.stop="openMenu('language', $event)">{{ t('navbar.selectLanguage') }}<Globe2 /></button>
          <button v-if="auth.isAuthenticated" type="button" @click="auth.logout('/')">{{ t('navbar.logout') }}<LogOut /></button>
        </div>
      </section>
    </dialog>
  </div>
</template>
