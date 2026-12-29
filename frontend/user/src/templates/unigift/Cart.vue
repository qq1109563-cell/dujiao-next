<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Gift, Minus, Plus, Trash2 } from 'lucide-vue-next'
import { useCart } from '../../composables/useCart'
import type { CartItem } from '../../stores/cart'
import OrderPage from './components/OrderPage.vue'
import OrderEmpty from './components/OrderEmpty.vue'
import GiftArt from './components/GiftArt.vue'
import { appleFace, hidePrice, formatSale } from './catalog'

const { t } = useI18n()
const {
  getLocalizedText, totalCurrency, cartItems, totalItems, totalAmount, cartItemKey, cartItemImage,
  itemSkuDisplay, itemSubtotalAmount, itemStockHint, quantityWarning, itemPurchaseMin, itemMaxQuantity,
  removeWithUndo, updateQty, handleQtyChange,
} = useCart()
const unpriced = (item: CartItem) => hidePrice({ slug: item.slug, price_amount: item.priceAmount }, totalCurrency.value)
const invalidQuantity = (item: CartItem) => item.quantity > itemMaxQuantity(item) || item.quantity < itemPurchaseMin(item)
const itemHasIssue = (item: CartItem) => unpriced(item) || invalidQuantity(item)
const itemTitleId = (item: CartItem) => 'cart-item-title-' + cartItemKey(item)
const itemStatusId = (item: CartItem) => 'cart-item-status-' + cartItemKey(item)
const itemWarningId = (item: CartItem) => 'cart-item-warning-' + cartItemKey(item)
const itemQuantityId = (item: CartItem) => 'cart-item-quantity-' + cartItemKey(item)
const itemDescribedBy = (item: CartItem) => {
  const ids: string[] = []
  if (unpriced(item) || itemStockHint(item)) ids.push(itemStatusId(item))
  if (quantityWarning(item)) ids.push(itemWarningId(item))
  return ids.join(' ') || undefined
}
const commitQtyOnEnter = (event: KeyboardEvent) => {
  ;(event.currentTarget as HTMLInputElement | null)?.blur()
}
const hasMissingPrice = computed(() => cartItems.value.some(unpriced))
const blocked = computed(() => hasMissingPrice.value || cartItems.value.some(invalidQuantity))
</script>

<template>
  <OrderPage :title="t('cart.title')" back="/products" :step="cartItems.length ? 'cart' : undefined">
    <OrderEmpty v-if="!cartItems.length" class="uo-cart-empty" />
    <div v-else class="uo-columns">
      <section class="uo-panel uo-lines" :aria-label="t('checkout.itemsTitle')">
        <article v-for="item in cartItems" :key="cartItemKey(item)" class="uo-product"
          :class="{ 'uo-product--invalid': itemHasIssue(item) }" :aria-labelledby="itemTitleId(item)">
          <RouterLink class="uo-cover" :to="{ name: 'product-detail', params: { slug: item.slug } }"
            :aria-label="getLocalizedText(item.title)">
            <GiftArt v-if="appleFace(item)" :product="{ slug: item.slug, images: [item.image] }" compact />
            <img v-else-if="cartItemImage(item)" :src="cartItemImage(item)" alt="" />
            <Gift v-else aria-hidden="true" />
          </RouterLink>
          <div class="uo-stack uo-compact">
            <div class="uo-line uo-title-row">
              <RouterLink :id="itemTitleId(item)" class="uo-product-name" :to="{ name: 'product-detail', params: { slug: item.slug } }">
                {{ getLocalizedText(item.title) }}
              </RouterLink>
              <button type="button" class="uo-icon-button" :aria-label="t('cart.remove') + ' ' + getLocalizedText(item.title)"
                @click="removeWithUndo(item)"><Trash2 :size="18" aria-hidden="true" /></button>
            </div>
            <p v-if="itemSkuDisplay(item) !== t('productDetail.skuFallback')" class="uo-note">{{ itemSkuDisplay(item) }}</p>
            <p class="uo-note">
              {{ item.purchaseType === 'guest' ? t('productPurchase.guest') : t('productPurchase.member') }}
              <span aria-hidden="true"> · </span>
              {{ item.fulfillmentType === 'auto' ? t('products.fulfillmentType.auto') : t('products.fulfillmentType.manual') }}
              <template v-if="!unpriced(item) && item.quantity > 1"> · {{ formatSale(item.priceAmount, totalCurrency) }} × {{ item.quantity }}</template>
            </p>
            <p v-if="unpriced(item)" :id="itemStatusId(item)" class="uo-error uo-item-status" role="status">
              {{ t('unigift.orders.notForSale') }}
            </p>
            <p v-else-if="itemStockHint(item)" :id="itemStatusId(item)" class="uo-item-status"
              :class="invalidQuantity(item) ? 'uo-error' : 'uo-note'">{{ itemStockHint(item) }}</p>
            <div class="uo-line uo-quantity-line">
              <div class="uo-qty" role="group" :aria-label="t('checkout.quantityLabel') + ' ' + getLocalizedText(item.title)">
                <button type="button" :disabled="item.quantity <= itemPurchaseMin(item) || itemMaxQuantity(item) === 0"
                  :aria-label="t('unigift.orders.less') + ' ' + getLocalizedText(item.title)"
                  :aria-controls="itemQuantityId(item)" @click="updateQty(item, Math.min(item.quantity - 1, itemMaxQuantity(item)))">
                  <Minus :size="16" aria-hidden="true" />
                </button>
                <input :id="itemQuantityId(item)" type="number" inputmode="numeric" step="1" autocomplete="off"
                  :aria-label="t('checkout.quantityLabel') + ' ' + getLocalizedText(item.title)" :aria-describedby="itemDescribedBy(item)"
                  :aria-invalid="invalidQuantity(item) || Boolean(quantityWarning(item))" :value="item.quantity"
                  :min="itemPurchaseMin(item)" :max="itemMaxQuantity(item)" :disabled="itemMaxQuantity(item) === 0"
                  @change="handleQtyChange(item, $event)" @keydown.enter.prevent="commitQtyOnEnter" />
                <button type="button" :disabled="item.quantity >= itemMaxQuantity(item)"
                  :aria-label="t('unigift.orders.more') + ' ' + getLocalizedText(item.title)"
                  :aria-controls="itemQuantityId(item)" @click="updateQty(item, Math.max(item.quantity + 1, itemPurchaseMin(item)))">
                  <Plus :size="16" aria-hidden="true" />
                </button>
              </div>
              <strong>{{ unpriced(item) ? t('unigift.orders.notForSale') : formatSale(itemSubtotalAmount(item), totalCurrency) }}</strong>
              <span class="uo-sr-feedback" aria-live="polite" aria-atomic="true">
                {{ getLocalizedText(item.title) }} · {{ t('checkout.quantityLabel') }} {{ item.quantity }}
              </span>
            </div>
            <p v-if="quantityWarning(item)" :id="itemWarningId(item)" class="uo-error" role="alert" aria-atomic="true">
              {{ quantityWarning(item) }}
            </p>
          </div>
        </article>
      </section>
      <aside class="uo-panel uo-stack uo-summary">
        <h2>{{ t('cart.summaryTitle') }}</h2>
        <p class="uo-line"><span>{{ t('cart.itemsCount') }}</span><strong>{{ totalItems }}</strong></p>
        <p class="uo-line uo-total" aria-live="polite" aria-atomic="true"><span>{{ t('cart.totalLabel') }}</span>
          <strong>{{ hasMissingPrice ? t('unigift.orders.notForSale') : formatSale(totalAmount, totalCurrency) }}</strong>
        </p>
        <p v-if="blocked" class="uo-warning" role="status">{{ t('unigift.orders.adjust') }}</p>
        <template v-else>
          <p class="uo-note">{{ t('unigift.orders.estimate') }}</p>
          <p v-if="cartItems.some(appleFace)" class="uo-note">{{ t('unigift.orders.region') }}</p>
          <RouterLink class="ug-button" to="/checkout">{{ t('cart.checkout') }}</RouterLink>
        </template>
        <RouterLink class="ug-button ug-button--quiet" to="/products">{{ t('unigift.orders.browse') }}</RouterLink>
      </aside>
    </div>
  </OrderPage>
</template>

<style scoped>
.uo-cart-empty {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  min-height: clamp(270px, 46svh, 430px);
  border-color: #e4e1ef;
  background: linear-gradient(145deg, #ffffff 0%, #fbfaff 55%, #f5f2ff 100%);
  box-shadow: 0 12px 36px rgb(50 36 100 / .06);
}
.uo-cart-empty::before {
  position: absolute;
  z-index: -1;
  inset: auto -12% -34% auto;
  width: min(280px, 64vw);
  aspect-ratio: 1;
  border-radius: 50%;
  background: #ece7ff;
  content: '';
  opacity: .58;
}
.uo-product {
  transition: background-color .18s ease, box-shadow .18s ease;
}
.uo-product--invalid {
  border-radius: 17px;
  background: #fff8f7;
  box-shadow: inset 3px 0 0 #b32e24;
}
.uo-product--invalid .uo-cover { background: #fff; }
.uo-item-status { margin-block: 2px; }
.uo-qty {
  background: var(--ug-surface);
  transition: border-color .18s ease, box-shadow .18s ease;
}
.uo-qty:focus-within {
  border-color: var(--ug-accent);
  box-shadow: 0 0 0 3px rgb(103 57 207 / .14);
}
.uo-qty input[aria-invalid=true] { color: #9f211d; }
.uo-sr-feedback {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
@media (max-width: 620px) {
  .uo-cart-empty { min-height: 330px; }
  .uo-product--invalid { margin-inline: -4px; padding-inline: 4px; }
  .uo-quantity-line { align-items: flex-start; }
  .uo-quantity-line > strong { max-width: min(45%, 180px); text-align: right; }
}
@media (prefers-reduced-motion: reduce) {
  .uo-product, .uo-qty { transition: none; }
}
</style>
