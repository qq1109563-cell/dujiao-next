<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useHead } from '@unhead/vue'
import { ChevronRight, LogOut, ReceiptText } from 'lucide-vue-next'
import { useUserAuthStore } from '../../stores/userAuth'
import type { PersonalSection } from '../../composables/usePersonalCenter'
import PersonalCenter from '../../views/PersonalCenter.vue'

// Keep account forms, permissions and verification challenges on the upstream implementation.
const props = withDefaults(defineProps<{ section?: PersonalSection }>(), { section: 'overview' })
const auth = useUserAuthStore()
const { t } = useI18n()
useHead({ title: () => t('navbar.personalCenter') + ' · ' + t('personalCenter.tabs.' + props.section) })
</script>

<template>
  <div class="ug-wrap ug-member">
    <div class="ug-member__tools">
      <RouterLink to="/guest/orders"><ReceiptText :size="16" />{{ t('navbar.guestOrders') }}<ChevronRight :size="14" /></RouterLink>
      <button type="button" @click="auth.logout('/')"><LogOut :size="16" />{{ t('navbar.logout') }}</button>
    </div>
    <PersonalCenter :section="section" />
  </div>
</template>

<style scoped>
.ug-member { padding-top: 12px; }
.ug-member__tools { display: flex; align-items: center; justify-content: space-between; gap: 18px; padding-bottom: 10px; }
.ug-member__tools > * { display: inline-flex; gap: 7px; align-items: center; min-height: 44px; font-size: 14px; color: var(--ug-muted); }
.ug-member__tools > :hover { color: var(--ug-text); }
.ug-member :deep(.min-h-screen) { min-height: 0; padding: 0 0 18px; overflow: visible; }
.ug-member :deep(.container) { padding-inline: 0; max-width: 100%; }
.ug-member :deep(.pc-panels), .ug-member :deep(aside) { min-width: 0; }
.ug-member :deep(.theme-float) { box-shadow: none; border-radius: 20px; }
.ug-member :deep(header .bg-foreground) { background: linear-gradient(145deg, #7156c7, #392968); }
.ug-member :deep(aside button) { min-height: 44px; }
.ug-member :deep(.pc-panels input) { min-width: 0; }
.ug-member :deep(.pc-panels td) { overflow-wrap: anywhere; }
@media (max-width: 1023px) {
  .ug-member :deep(aside .theme-float) { background: transparent; padding-inline: 0; }
  .ug-member :deep(aside button.bg-foreground) { background-color: var(--ug-text); color: white; }
  .ug-member :deep(aside button:not(.bg-foreground)) { background-color: white; }
}
</style>
