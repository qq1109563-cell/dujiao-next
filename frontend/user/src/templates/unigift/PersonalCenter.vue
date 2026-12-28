<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useHead } from '@unhead/vue'
import { ChevronLeft, ChevronRight, CircleCheck, CircleUserRound, LifeBuoy, LogOut, ReceiptText, ShieldCheck } from 'lucide-vue-next'
import { useUserAuthStore } from '../../stores/userAuth'
import { usePersonalCenter, type PersonalSection } from '../../composables/usePersonalCenter'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { pageAlertToneClass, pageAlertVariant } from '../../utils/alerts'
import MemberOrders from './components/MemberOrders.vue'
import MemberReminders from './components/MemberReminders.vue'
import MemberBenefits from './components/MemberBenefits.vue'
import './styles/member.css'

// Reuse the existing forms, permissions and verification challenges, loading only the requested panel.
const panels = {
  profile: defineAsyncComponent(() => import('../../views/personal/ProfilePanel.vue')),
  security: defineAsyncComponent(() => import('../../views/personal/SecurityPanel.vue')),
  orders: defineAsyncComponent(() => import('../../views/personal/OrdersPanel.vue')),
  wallet: defineAsyncComponent(() => import('../../views/personal/WalletPanel.vue')),
  affiliate: defineAsyncComponent(() => import('../../views/personal/AffiliatePanel.vue')),
  giftCard: defineAsyncComponent(() => import('../../views/personal/GiftCardPanel.vue')),
  api: defineAsyncComponent(() => import('../../views/personal/ApiPanel.vue')),
}
const props = withDefaults(defineProps<{ section?: PersonalSection }>(), { section: 'overview' })
const auth = useUserAuthStore()
const { t } = useI18n()
const center = usePersonalCenter(() => props.section)
const { userProfileStore: profile, visibleSectionItems, currentSection, globalAlert, levelName,
  emailVerifiedLabel, emailVerifiedVariant, switchSection } = center
// Do not present a hidden tenant feature, including when opened from an old bookmark.
const active = computed(() => visibleSectionItems.value.find(item => item.key === currentSection.value))
const section = computed(() => active.value?.key ?? 'overview')
const overview = computed(() => section.value === 'overview')
const account = computed(() => profile.profile?.id === auth.user?.id ? profile.profile : null)
const displayName = computed(() => account.value?.nickname?.trim() || account.value?.email || t('navbar.personalCenter'))
const initial = computed(() => Array.from(displayName.value)[0]?.toUpperCase())
const menu = computed(() => {
  const order: PersonalSection[] = ['orders', 'profile', 'security', 'wallet', 'giftCard', 'affiliate', 'reseller', 'api']
  return visibleSectionItems.value.filter(item => item.key !== 'overview')
    .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
})
function label(key: PersonalSection) {
  return key === 'giftCard' ? t('unigift.memberV3.redeem') : t('personalCenter.tabs.' + key)
}
const title = computed(() => overview.value ? t('navbar.personalCenter') : label(section.value))
useHead({ title: () => t('navbar.personalCenter') + ' · ' + label(section.value) })

// The shared store returns false on a request failure as well as clearing the list.
// Observe the result so an outage cannot be mistaken for an account with no orders.
const recentFailed = ref(false)
const awaitingOrders = ref(true)
profile.$onAction(({ name, after }) => {
  if (name !== 'loadRecentOrders') return
  after(ok => {
    recentFailed.value = ok === false
    awaitingOrders.value = false
  })
})
async function retryProfile() {
  if (await profile.loadProfile()) globalAlert.value = null
}
</script>

<template>
  <div class="ug-wrap ug-member" :class="{ 'um-overview': overview }">
    <header class="um-bar">
      <RouterLink v-if="!overview" class="um-back" to="/me"><ChevronLeft :size="17" aria-hidden="true" />{{ t('unigift.memberV3.back') }}</RouterLink>
      <h1>{{ title }}</h1>
      <div class="ug-member__tools">
        <RouterLink to="/guest/orders"><ReceiptText :size="16" aria-hidden="true" />{{ t('navbar.guestOrders') }}</RouterLink>
        <button type="button" @click="auth.logout('/')"><LogOut :size="16" aria-hidden="true" />{{ t('navbar.logout') }}</button>
      </div>
    </header>
    <Alert v-if="globalAlert" :variant="pageAlertVariant(globalAlert.level)" :class="pageAlertToneClass(globalAlert.level)">
      <AlertDescription>{{ globalAlert.message }}</AlertDescription>
      <button class="ug-link" type="button" :disabled="profile.loadingProfile" @click="retryProfile">{{ t('errorBoundary.retry') }}</button>
    </Alert>
    <div class="um-layout">
      <RouterLink class="um-identity um-surface" to="/me/profile" :aria-label="t('personalCenter.tabs.profile')">
        <div class="um-avatar" aria-hidden="true"><span v-if="account">{{ initial }}</span><CircleUserRound v-else :size="30" /></div>
        <div class="um-credentials">
          <strong :title="displayName">{{ displayName }}</strong>
          <span v-if="account?.nickname && account.email" dir="ltr" :title="account.email">{{ account.email }}</span>
          <div v-if="account" class="um-tags">
            <span :class="'um-' + emailVerifiedVariant"><CircleCheck v-if="account.email_verified_at" :size="14" aria-hidden="true" />{{ emailVerifiedLabel }}</span>
            <span v-if="profile.currentLevel">{{ levelName(profile.currentLevel) }}</span>
          </div>
        </div>
        <ChevronRight :size="17" aria-hidden="true" />
      </RouterLink>

      <div class="um-content pc-panels">
        <template v-if="overview">
          <div v-if="awaitingOrders || profile.loadingProfile" class="theme-skeleton um-loading" role="status"><span class="sr-only">{{ t('common.loading') }}</span></div>
          <MemberOrders v-else-if="auth.isAuthenticated" :failed="recentFailed" />
          <MemberReminders />
          <MemberBenefits v-if="account" :center="center" />
        </template>
        <section v-else-if="section === 'reseller' && center.canAccessResellerConsole.value" class="um-surface um-inset">
          <h2>{{ t('resellerConsole.title') }}</h2>
          <p class="um-muted">{{ t('resellerConsole.dashboard.description') }}</p>
          <RouterLink class="ug-button" to="/reseller">{{ t('resellerConsole.nav.dashboard') }}</RouterLink>
        </section>
        <template v-else-if="section !== 'reseller' && section !== 'overview'">
          <aside v-if="section === 'giftCard'" class="um-callout">
            <ShieldCheck :size="19" aria-hidden="true" />
            <p>{{ t('unigift.memberV3.walletHint') }} <RouterLink class="ug-link" to="/me/orders">{{ t('orders.title') }}<ChevronRight :size="15" aria-hidden="true" /></RouterLink></p>
          </aside>
          <div class="um-panel" :class="'um-panel--' + section">
            <Suspense :timeout="0">
              <component :is="panels[section]" :key="section" v-bind="section === 'orders' ? { compactSummary: true } : {}" />
              <template #fallback><div class="theme-skeleton um-loading" role="status"><span class="sr-only">{{ t('common.loading') }}</span></div></template>
            </Suspense>
          </div>
        </template>
      </div>

      <nav class="um-nav um-surface" :aria-label="t('unigift.memberV3.settings')">
        <button v-for="item in menu" :key="item.key" type="button" :aria-current="section === item.key ? 'page' : undefined"
          @click="switchSection(item.key)">
          <component :is="item.icon" :size="19" aria-hidden="true" /><span>{{ label(item.key) }}</span><ChevronRight :size="16" aria-hidden="true" />
        </button>
        <RouterLink to="/about#contact"><LifeBuoy :size="19" aria-hidden="true" /><span>{{ t('unigift.contact') }}</span><ChevronRight :size="16" aria-hidden="true" /></RouterLink>
      </nav>
    </div>
  </div>
</template>
