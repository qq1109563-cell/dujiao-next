<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Gift } from 'lucide-vue-next'
import { Badge } from '@/components/ui/badge'
import type { useOrderDisplayHelpers } from '../../../composables/useOrderDisplayHelpers'
import OrderDelivery from './OrderDelivery.vue'

const props = defineProps<{
  order: any
  guest?: boolean
  helpers: ReturnType<typeof useOrderDisplayHelpers>
  downloading: boolean
}>()
defineEmits<{ download: [orderNo: string] }>()
const { t } = useI18n()
const {
  statusLabel, statusVariant, fulfillmentStatusLabelText, fulfillmentTypeLabelText,
  getLocalizedText, formatDate, formatMoney, formatDiscountMoney, hasDiscountAmount,
  orderItemImage, orderItemSkuText, manualSubmissionRows, hasItemDiscount, formatItemDiscountTotal,
  formatItemPaidAmount, resolvedChildStatus, instructionBlocks, fulfillmentDeliveryLines, isFulfillmentTruncated,
  refundReasonText, showRefundRecordsCard, refundRecords, showTimeCard,
} = props.helpers

const deliveries = computed(() => {
  const children: any[] = Array.isArray(props.order.children) ? props.order.children : []
  if (!children.length) return [{ data: props.order, child: false }]
  const sections = children.map(data => ({ data, child: true }))
  // Some older orders mix a parent fulfillment with independently delivered items.
  if (props.order.fulfillment) sections.push({ data: props.order, child: false })
  return sections
})
const itemDiscounts = [
  ['coupon_discount_amount', 'orderDetail.couponDiscountLabel'],
  ['promotion_discount_amount', 'orderDetail.promotionDiscountLabel'],
  ['wholesale_discount_amount', 'orderDetail.wholesaleDiscountLabel'],
  ['member_discount_amount', 'orderDetail.memberDiscountLabel'],
] as const
const totals = computed(() => {
  const order = props.order
  const amount = (key: string) => formatMoney(order[key], order.currency)
  const discount = (key: string) => formatDiscountMoney(order[key], order.currency)
  return [
    { name: 'orderDetail.amountOriginal', value: amount('original_amount') },
    ...itemDiscounts.map(([key, name]) => ({
      name: key === 'coupon_discount_amount' ? 'orderDetail.amountDiscount' : name,
      field: key === 'coupon_discount_amount' ? 'discount_amount' : key,
    })).filter(({ field }) => hasDiscountAmount(order[field])).map(({ name, field }) => ({ name, value: discount(field) })),
    ...(!props.guest && hasDiscountAmount(order.wallet_paid_amount) ? [{ name: 'orderDetail.amountWalletPaid', value: amount('wallet_paid_amount') }] : []),
    ...(!props.guest && hasDiscountAmount(order.online_paid_amount) ? [{ name: 'orderDetail.amountOnlinePaid', value: amount('online_paid_amount') }] : []),
    ...(hasDiscountAmount(order.refunded_amount) ? [{ name: 'orderDetail.amountRefunded', value: amount('refunded_amount') }] : []),
  ]
})
</script>

<template>
  <section v-for="{ data, child } in deliveries" :key="data.order_no || data.id" class="uo-stack uo-panel uo-goods" :class="{ 'uo-goods--partial': child && resolvedChildStatus(data) === 'partially_delivered' }">
    <div v-if="child && (order.children.length > 1 || resolvedChildStatus(data) !== order.status)" class="uo-line uo-note">
      <div>
        <p class="uo-child-order-number">{{ t('orderDetail.childOrderNo') }} <bdi dir="ltr" translate="no">{{ data.order_no }}</bdi></p>
        <p>{{ t('orderDetail.childOrderAmount') }} {{ formatMoney(data.total_amount, data.currency || order.currency) }}</p>
      </div>
      <Badge :variant="statusVariant(resolvedChildStatus(data))">{{ statusLabel(resolvedChildStatus(data)) }}</Badge>
    </div>
    <div v-if="data.items?.length" class="uo-lines">
      <article v-for="(item, index) in data.items" :key="item.id || index" class="uo-product">
        <div class="uo-cover">
          <img v-if="orderItemImage(item)" :src="orderItemImage(item)" alt="" />
          <Gift v-else aria-hidden="true" />
        </div>
        <div class="uo-stack uo-compact">
          <div class="uo-line uo-title-row">
            <h3 class="uo-product-name">{{ getLocalizedText(item.title) }}</h3>
            <strong>{{ formatItemPaidAmount(item, data.currency || order.currency) }}</strong>
          </div>
          <p v-if="orderItemSkuText(item) !== t('productDetail.skuFallback')" class="uo-note">{{ orderItemSkuText(item) }}</p>
          <p class="uo-note">
            <template v-if="item.quantity > 1 || hasItemDiscount(item)">{{ formatMoney(item.original_unit_price, data.currency || order.currency) }} × {{ item.quantity }}</template>
            <template v-else>{{ t('orderDetail.quantityLabel') }} {{ item.quantity }}</template>
            · {{ fulfillmentTypeLabelText(item.fulfillment_type) }}
          </p>
          <p v-if="item.tags?.length" class="uo-note">{{ item.tags.join(' · ') }}</p>
          <details v-if="manualSubmissionRows(item.manual_form_submission, item.manual_form_schema_snapshot).length">
            <summary class="uo-link">{{ t('orderDetail.manualSubmissionTitle') }}</summary>
            <p v-for="row in manualSubmissionRows(item.manual_form_submission, item.manual_form_schema_snapshot)" :key="row.key" class="uo-line uo-note">
              {{ row.label }} <span>{{ row.value }}</span>
            </p>
          </details>
          <details v-if="hasItemDiscount(item)">
            <summary class="uo-link">{{ t('orderDetail.itemDiscountTotalLabel') }} {{ formatItemDiscountTotal(item, data.currency || order.currency) }}</summary>
            <p class="uo-line uo-note">{{ t('orderDetail.totalPriceLabel') }}<span>{{ formatMoney(item.original_total_price, data.currency || order.currency) }}</span></p>
            <template v-for="[key, name] in itemDiscounts" :key="key">
              <p v-if="hasDiscountAmount(item[key])" class="uo-line uo-note">{{ t(name) }}<span>{{ formatDiscountMoney(item[key], data.currency || order.currency) }}</span></p>
            </template>
          </details>
        </div>
      </article>
    </div>
    <p v-else class="uo-note">{{ t('orderDetail.noItems') }}</p>
    <template v-if="data.fulfillment">
      <div class="uo-line uo-fulfillment-heading">
        <div class="uo-stack uo-compact">
          <h2>{{ t('orderDetail.fulfillmentTitle') }}</h2>
          <p class="uo-note">{{ fulfillmentTypeLabelText(data.fulfillment.type) }}</p>
        </div>
        <Badge :variant="data.fulfillment.status === 'delivered' ? 'success' : 'warning'">{{ fulfillmentStatusLabelText(data.fulfillment.status) }}</Badge>
      </div>
      <p v-if="data.fulfillment.status === 'delivered'" class="uo-note uo-delivery-hint">{{ t('unigift.helpExtra.delivery', { show: t('unigift.orders.show') }) }}</p>
      <OrderDelivery :fulfillment="data.fulfillment" :items="data.items" :lines="fulfillmentDeliveryLines(data.fulfillment)"
        :truncated="isFulfillmentTruncated(data.fulfillment)" :downloading="downloading"
        @download="$emit('download', data.order_no || order.order_no)" />
      <template v-if="data.fulfillment.status === 'delivered'">
        <details v-for="(block, index) in instructionBlocks(data.items)" :key="index" class="uo-instructions">
          <summary class="uo-link">{{ t('orderDetail.instructionsTitle') }} {{ block.title }}</summary>
          <!-- instructionBlocks sanitizes the merchant's markup through the shared allowlist. -->
          <div class="prose prose-sm max-w-none" v-html="block.html" />
        </details>
      </template>
    </template>
    <p v-else-if="child" class="uo-note">{{ t('orderDetail.childFulfillmentEmpty') }}</p>
    <details v-if="child && order.children.length === 1 && resolvedChildStatus(data) === order.status" class="uo-compact-child">
      <summary class="uo-link">{{ t('orderDetail.childOrdersTitle') }}</summary>
      <p class="uo-note uo-child-order-number">{{ t('orderDetail.childOrderNo') }} <bdi dir="ltr" translate="no">{{ data.order_no }}</bdi></p>
      <p class="uo-note">{{ t('orderDetail.childOrderAmount') }} {{ formatMoney(data.total_amount, data.currency || order.currency) }}</p>
      <div class="uo-line uo-note"><span>{{ t('orderDetail.fulfillmentStatus') }}</span><Badge :variant="statusVariant(resolvedChildStatus(data))">{{ statusLabel(resolvedChildStatus(data)) }}</Badge></div>
    </details>
  </section>
  <section class="uo-panel uo-stack">
    <h2>{{ t('orderDetail.amountTitle') }}</h2>
    <p v-for="row in totals" :key="row.name" class="uo-line"><span>{{ t(row.name) }}</span><strong>{{ row.value }}</strong></p>
    <p class="uo-line uo-total">{{ t('unigift.orders.total') }}<strong>{{ formatMoney(order.total_amount, order.currency) }}</strong></p>
  </section>
  <section v-if="showRefundRecordsCard" class="uo-panel uo-stack">
    <h2>{{ t('orderDetail.refundRecordsTitle') }}</h2>
    <div v-for="(record, i) in refundRecords" :key="i" class="uo-stack uo-compact">
      <div class="uo-line"><time>{{ formatDate(record.created_at) }}</time><strong>{{ formatMoney(record.amount, record.currency || order.currency) }}</strong></div>
      <p class="uo-note">{{ t('orderDetail.refundRecordReason') }} {{ refundReasonText(record.remark) }}</p>
    </div>
    <p v-if="!refundRecords.length" class="uo-note">{{ t('orderDetail.refundRecordsEmpty') }}</p>
  </section>
  <section v-if="showTimeCard" class="uo-panel uo-stack">
    <h2>{{ t('orderDetail.timeTitle') }}</h2>
    <p class="uo-line">{{ t('orderDetail.createdAtLabel') }}<time>{{ formatDate(order.created_at) }}</time></p>
    <p v-if="order.paid_at" class="uo-line">{{ t('orderDetail.paidAtLabel') }}<time>{{ formatDate(order.paid_at) }}</time></p>
    <p v-if="order.expires_at && !order.paid_at" class="uo-line">{{ t('orderDetail.expiresAtLabel') }}<time>{{ formatDate(order.expires_at) }}</time></p>
    <p v-if="order.canceled_at" class="uo-line">{{ t('orderDetail.canceledAtLabel') }}<time>{{ formatDate(order.canceled_at) }}</time></p>
  </section>
</template>

<style scoped>
.uo-fulfillment-heading { align-items: flex-start; }
.uo-fulfillment-heading > .uo-stack { flex: 1 1 12rem; }
.uo-delivery-hint { margin-top: -8px; }
.uo-child-order-number { overflow-wrap: anywhere; }
.uo-child-order-number bdi { overflow-wrap: anywhere; }
.uo-goods--partial { border-color: color-mix(in srgb, var(--ug-accent) 28%, var(--ug-line)); }
</style>
