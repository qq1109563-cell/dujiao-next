<template>
  <div v-if="props.channels.length > 0" class="grid grid-cols-1 md:grid-cols-2 gap-4">
    <button v-for="channel in props.channels" :key="channel.id"
      :disabled="isDisabled(channel)"
      :title="isDisabled(channel) ? channelHint(channel) : ''"
      @click="handleSelect(channel)"
      class="text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60"
      :class="channelClass(props.modelValue === channel.id && !isDisabled(channel))">
      <div class="flex w-full items-center justify-between gap-2">
        <div class="flex min-w-0 items-center gap-2">
          <img v-if="channel.icon && !hasIconFailed(channel)" :src="getImageUrl(channel.icon)" loading="lazy" class="h-6 w-6 rounded object-contain shrink-0" alt="" aria-hidden="true" @error="markIconFailed(channel)" />
          <span v-else class="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md" :class="iconContainerClass(channel)" aria-hidden="true">
            <svg v-if="resolvePaymentChannelIcon(channel) === 'alipay'" viewBox="0 0 24 24" class="h-6 w-6" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="12" fill="#1677FF" /><path d="M5.6 12.4c2.7 1.9 5 2.8 7.1 2.8 1.4 0 2.6-.4 3.7-1.2-1.8-.4-3.4-.9-4.9-1.6-1.5-.7-3-1.7-4.4-2.9-.4-.4-.3-.8.2-1.1 1.4-.9 3.3-1.3 5.1-.9 1.7.4 2.9 1.4 3.7 2.8.2.4.1.7-.1.9-.3.3-.7.3-1 0-.6-.7-1.4-1.3-2.5-1.5-1.1-.2-2.2 0-3.1.4 1.9 1.3 4.6 2.5 8.2 3.5.8.2 1.2.7 1.1 1.2-.1.5-.6.7-1.3.5-4.9-1-8.9-2.4-11.9-4.1Z" fill="white" /></svg>
            <svg v-else-if="resolvePaymentChannelIcon(channel) === 'wechat'" viewBox="0 0 24 24" class="h-6 w-6" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="12" fill="#07C160" /><path d="M7.1 8.2c0-2 2-3.6 4.6-3.6s4.6 1.6 4.6 3.6-2 3.6-4.6 3.6c-.6 0-1.2-.1-1.7-.3l-1.8 1 .4-1.6c-.9-.7-1.5-1.6-1.5-2.7Zm3.1-.2a.7.7 0 1 0 0-1.4.7.7 0 0 0 0 1.4Zm3 0a.7.7 0 1 0 0-1.4.7.7 0 0 0 0 1.4Z" fill="white" /><path d="M8.4 12.3c-2.1.2-3.6 1.6-3.6 3.3 0 1 .5 1.9 1.4 2.5l-.3 1.3 1.5-.8c.4.1.8.2 1.2.2 2.2 0 4-1.4 4-3.2 0-.9-.5-1.7-1.3-2.3-.7-.6-1.7-.9-2.9-1Zm-1.2 3.2a.6.6 0 1 0 0-1.2.6.6 0 0 0 0 1.2Zm2.5 0a.6.6 0 1 0 0-1.2.6.6 0 0 0 0 1.2Z" fill="white" /></svg>
            <svg v-else-if="resolvePaymentChannelIcon(channel) === 'usdt'" viewBox="0 0 24 24" class="h-6 w-6" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="12" fill="#26A17B" /><path d="M6.2 6.2h11.6v2.1h-4.4v2.1c2.5.1 4.2.5 4.2 1.2 0 .9-2.5 1.6-5.6 1.6s-5.6-.7-5.6-1.6c0-.7 1.7-1.1 4.2-1.2V8.3H6.2V6.2Zm5.8 8c2.6 0 4.5-.4 4.5-1.1 0-.4-.8-.7-2.2-.9v4.4h-4.6v-4.4c-1.4.2-2.2.5-2.2.9 0 .7 1.9 1.1 4.5 1.1Zm0 .5c-3.1 0-5.6-.7-5.6-1.6v2.2c0 .9 2.5 1.6 5.6 1.6s5.6-.7 5.6-1.6v-2.2c0 .9-2.5 1.6-5.6 1.6Z" fill="white" /></svg>
            <svg v-else-if="resolvePaymentChannelIcon(channel) === 'paypal'" viewBox="0 0 24 24" class="h-6 w-6" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="12" fill="#003087" /><path d="M8.2 5.5h4.3c2.5 0 3.7 1.2 3.2 3.2-.4 1.8-1.9 2.8-4.1 2.8h-1.4l-.9 4.8H7.1L8.2 5.5Zm2.5 2.1-.2 1.8h1.2c.9 0 1.5-.4 1.7-1 .2-.6-.2-.8-1-.8H10.7Zm-1.1 5.4h4.1c2.1 0 3.5 1 3.1 2.7-.4 1.7-1.8 2.7-4 2.7h-1.4l-.4 2h-2.2l.8-7.4Z" fill="white" /></svg>
            <svg v-else-if="resolvePaymentChannelIcon(channel) === 'stripe'" viewBox="0 0 24 24" class="h-6 w-6" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="12" fill="#635BFF" /><path d="M17.4 8.1c-1-.5-2.1-.8-3.3-.8-1.8 0-2.8.7-2.8 1.6 0 1.1 1.3 1.4 2.8 1.8 2.1.5 3.7 1.2 3.7 3.4 0 2-1.6 3.5-4.4 3.5-1.6 0-3-.4-4.1-1.1v-2.7c1.2.9 2.6 1.4 4 1.4 1 0 1.6-.3 1.6-.9 0-.7-.9-.9-2.4-1.3-2.1-.5-4-1.3-4-3.8 0-2.2 1.8-3.6 4.7-3.6 1.5 0 2.9.3 4.2 1v2.5Z" fill="white" /></svg>
            <svg v-else-if="resolvePaymentChannelIcon(channel) === 'card'" viewBox="0 0 24 24" class="h-6 w-6" aria-hidden="true" focusable="false"><rect width="24" height="24" rx="6" fill="#475569" /><rect x="4.5" y="7" width="15" height="10" rx="1.5" fill="white" /><path d="M4.5 10h15v1.8h-15zM7 14.2h4.2v1.2H7z" fill="#475569" /></svg>
            <svg v-else viewBox="0 0 24 24" class="h-6 w-6" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="12" fill="#475569" /><circle cx="7.5" cy="12" r="1.2" fill="white" /><circle cx="12" cy="12" r="1.2" fill="white" /><circle cx="16.5" cy="12" r="1.2" fill="white" /></svg>
          </span>
          <div class="min-w-0 text-foreground font-medium break-words">{{ channel.name }}</div>
        </div>
        <Check v-if="props.ink && props.modelValue === channel.id && !isDisabled(channel)" class="h-4 w-4 shrink-0" :stroke-width="3" :aria-label="t('payment.selected')" />
        <Badge v-else-if="props.modelValue === channel.id && !isDisabled(channel)" variant="accent" size="xs">
          {{ t('payment.selected') }}
        </Badge>
      </div>
      <div v-if="channel.fee_policy === 'customer_surcharge' || isDisabled(channel)" class="mt-2 grid gap-0.5 text-xs">
        <div v-if="channel.fee_policy === 'customer_surcharge'" class="font-medium text-warning">
          {{ t('payment.feeLabel') }}：{{ customerFeeDescription(channel) }}
        </div>
        <div v-if="isDisabled(channel)" class="text-warning">
          {{ channelHint(channel) }}
        </div>
      </div>
    </button>
  </div>
  <div v-else-if="props.showBalanceOption" class="text-sm text-muted-foreground">
    {{ t('payment.channelEmptyUseBalance') }}
  </div>
  <div v-else class="text-sm text-muted-foreground">
    {{ t('payment.channelEmpty') }}
  </div>
</template>

<script setup lang="ts">
import { reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check } from 'lucide-vue-next'
import { getImageUrl } from '../../utils/image'
import { Badge } from '@/components/ui/badge'
import { resolvePaymentChannelIcon } from './paymentChannelIcon'

const emit = defineEmits<{
  'update:modelValue': [value: number]
}>()

const failedIconKeys = reactive(new Set<string>())

const iconKey = (channel?: any) => String(channel?.id ?? '') + ':' + String(channel?.icon ?? '')
const hasIconFailed = (channel?: any) => failedIconKeys.has(iconKey(channel))
const markIconFailed = (channel?: any) => {
  if (channel?.icon) failedIconKeys.add(iconKey(channel))
}

const iconContainerClass = (channel?: any) => ({
  'bg-blue-50': resolvePaymentChannelIcon(channel) === 'alipay',
  'bg-green-50': resolvePaymentChannelIcon(channel) === 'wechat',
  'bg-emerald-50': resolvePaymentChannelIcon(channel) === 'usdt',
  'bg-indigo-50': resolvePaymentChannelIcon(channel) === 'paypal' || resolvePaymentChannelIcon(channel) === 'stripe',
  'bg-slate-100': resolvePaymentChannelIcon(channel) === 'card' || resolvePaymentChannelIcon(channel) === 'generic',
})

const { t } = useI18n()

const props = defineProps<{
  channels: any[]
  modelValue: number | null
  showBalanceOption: boolean
  // 默认模板用：选中态为墨色描边而非主题色
  ink?: boolean
  isChannelDisabledForAmount?: (channel?: any) => boolean
  channelAmountLimitHint?: (channel?: any) => string
}>()

const channelClass = (selected: boolean) => {
  if (props.ink) return ['min-h-[64px] p-3.5 rounded-2xl border-2 flex flex-col justify-center', selected ? 'border-foreground bg-card' : 'border-transparent bg-secondary hover:border-foreground/40']
  return ['p-4 border rounded-xl', selected ? 'border-primary/45 bg-primary/10' : 'bg-card hover:border-foreground/25']
}

const isDisabled = (channel?: any) => {
  if (!props.isChannelDisabledForAmount) return false
  return Boolean(props.isChannelDisabledForAmount(channel))
}

const channelHint = (channel?: any) => {
  if (!props.channelAmountLimitHint) return ''
  return String(props.channelAmountLimitHint(channel) || '')
}

const customerFeeDescription = (channel?: any) => {
  const parts: string[] = []
  const rate = Number(channel?.fee_rate || 0)
  const fixed = Number(channel?.fixed_fee || 0)
  if (rate > 0) parts.push(`${rate.toFixed(2)}%`)
  if (fixed > 0) parts.push(fixed.toFixed(2))
  return parts.join(' + ') || t('payment.feeFree')
}

const handleSelect = (channel?: any) => {
  if (!channel || isDisabled(channel)) return
  const id = Number(channel.id)
  if (!Number.isFinite(id) || id <= 0) return
  emit('update:modelValue', id)
}
</script>
