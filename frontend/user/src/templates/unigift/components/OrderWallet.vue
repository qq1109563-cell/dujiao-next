<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Wallet } from 'lucide-vue-next'
const { t } = useI18n()
const balance = defineModel<boolean>({ required: true })
defineProps<{
  loading: boolean
  walletOnly: boolean
  walletBalance: string
  walletPaid: string
  onlinePaid: string
  insufficient: boolean
}>()
</script>

<template>
  <div class="uo-stack uo-compact uo-wallet">
    <div class="uo-line">
      <span class="uo-actions"><Wallet aria-hidden="true" :size="18" />{{ t('payment.walletBalanceLabel') }}</span>
      <strong>{{ loading ? t('common.loading') : walletBalance }}</strong>
    </div>
    <label class="uo-actions">
      <input v-model="balance" type="checkbox" :disabled="walletOnly || loading" />
      {{ walletOnly ? t('payment.walletOnlyHint') : t('payment.useBalance') }}
    </label>
    <template v-if="balance && !loading">
      <p class="uo-line uo-note">{{ t('payment.walletDeductLabel') }}<strong>{{ walletPaid }}</strong></p>
      <p v-if="!walletOnly" class="uo-line uo-note">{{ t('payment.onlinePayLabel') }}<strong>{{ onlinePaid }}</strong></p>
      <p v-else-if="insufficient" class="uo-warning">{{ t('payment.walletInsufficientHint') }}</p>
    </template>
  </div>
</template>
