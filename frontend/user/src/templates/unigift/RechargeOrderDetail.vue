<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Badge } from '@/components/ui/badge'
import { useRechargeOrderDetail } from '../../composables/useRechargeOrderDetail'
import OrderPage from './components/OrderPage.vue'
import OrderPaymentCode from './components/OrderPaymentCode.vue'

const { t } = useI18n()
const {
  loading, checkingPayment, recharge, payment, walletAddressCopied, qrImageUrl,
  isPending, payLink, showTelegramPayHint, qrUsingPayLinkFallback, showQRCode,
  cryptoWalletAddress, cryptoPaymentDetails, customerFeeApplied,
  rechargeStatusText, rechargeStatusVariant, formatMoney, formatDate,
  loadDetail, checkPayment, handleOpenPayLink, handleCopyWalletAddress,
} = useRechargeOrderDetail()
</script>

<template>
  <OrderPage class="uo-narrow" :title="t('rechargeOrder.title')" back="/me/orders" :back-text="t('rechargeOrder.backList')">
    <div v-if="loading" class="theme-skeleton uo-loading" role="status"><span class="sr-only">{{ t('common.loading') }}</span></div>
    <section v-else-if="!recharge" class="uo-panel uo-blank">
      <h2>{{ t('rechargeOrder.notFound') }}</h2>
      <button type="button" class="ug-button" @click="loadDetail()">{{ t('errorBoundary.retry') }}</button>
    </section>
    <div v-else class="uo-stack">
      <section class="uo-stack uo-panel">
        <div class="uo-line">
          <h2>{{ t('rechargeOrder.rechargeAmount') }} {{ formatMoney(recharge.amount, recharge.currency) }}</h2>
          <Badge :variant="rechargeStatusVariant(recharge.status)">{{ rechargeStatusText(recharge.status) }}</Badge>
        </div>
        <p class="uo-line">{{ t('personalCenter.wallet.rechargeNoLabel') }}<strong>{{ recharge.recharge_no }}</strong></p>
        <p v-if="customerFeeApplied" class="uo-line">{{ t('payment.feeAmountLabel') }}<strong>{{ formatMoney(recharge.fee_amount, recharge.currency) }}</strong></p>
        <p v-if="Number(recharge.refunded_amount) > 0" class="uo-line">{{ t('orderDetail.amountRefunded') }}<strong>{{ formatMoney(recharge.refunded_amount, recharge.currency) }}</strong></p>
        <p class="uo-line uo-total">{{ t('personalCenter.wallet.payAmountLabel') }}<strong>{{ formatMoney(recharge.payable_amount, recharge.currency) }}</strong></p>
        <p v-if="recharge.status === 'success'" class="uo-success" role="status">{{ t('personalCenter.wallet.rechargeSuccess') }}</p>
      </section>
      <section v-if="isPending" class="uo-stack uo-panel">
        <h2>{{ t('rechargeOrder.paymentTitle') }}</h2>
        <p class="uo-note">{{ t('personalCenter.wallet.pendingHint') }}</p>
        <OrderPaymentCode :show-qr="showQRCode" :qr-image="qrImageUrl" :fallback="qrUsingPayLinkFallback"
          :details="cryptoPaymentDetails" :wallet="cryptoWalletAddress" :copied="walletAddressCopied" @copy="handleCopyWalletAddress" />
        <div class="uo-actions">
          <button v-if="payLink" type="button" class="ug-button" @click="handleOpenPayLink">{{ t('payment.openPayLink') }}</button>
          <button type="button" class="ug-button ug-button--quiet" :disabled="checkingPayment" @click="checkPayment">
            {{ checkingPayment ? t('personalCenter.wallet.checkingPayStatus') : t('personalCenter.wallet.checkPayStatus') }}
          </button>
        </div>
        <p v-if="showTelegramPayHint" class="uo-note">{{ t('payment.telegramExternalHint') }}</p>
      </section>
      <section class="uo-stack uo-panel">
        <h2>{{ t('rechargeOrder.timeTitle') }}</h2>
        <p class="uo-line">{{ t('rechargeOrder.createdAtLabel') }}<time>{{ formatDate(recharge.created_at) }}</time></p>
        <p v-if="recharge.paid_at" class="uo-line">{{ t('rechargeOrder.paidAtLabel') }}<time>{{ formatDate(recharge.paid_at) }}</time></p>
        <p v-if="payment?.expires_at" class="uo-line">{{ t('payment.expiresAt') }}<time>{{ formatDate(payment.expires_at) }}</time></p>
        <p v-if="recharge.remark" class="uo-line">{{ t('rechargeOrder.remarkLabel') }}<span>{{ recharge.remark }}</span></p>
      </section>
    </div>
  </OrderPage>
</template>
