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
const hasMissingPrice = computed(() => cartItems.value.some(unpriced))
const blocked = computed(() => hasMissingPrice.value || cartItems.value.some(invalidQuantity))
</script>

<template>
  <OrderPage :title="t('cart.title')" back="/products" :step="cartItems.length ? 'cart' : undefined">
    <OrderEmpty v-if="!cartItems.length" />
    <div v-else class="uo-columns">
      <section class="uo-panel uo-lines" :aria-label="t('checkout.itemsTitle')">
        <article v-for="item in cartItems" :key="cartItemKey(item)" class="uo-product">
          <RouterLink class="uo-cover" :to="{ name: 'product-detail', params: { slug: item.slug } }"
            :aria-label="getLocalizedText(item.title)">
            <GiftArt v-if="appleFace(item)" :product="{ slug: item.slug, images: [item.image] }" compact />
            <img v-else-if="cartItemImage(item)" :src="cartItemImage(item)" alt="" />
            <Gift v-else aria-hidden="true" />
          </RouterLink>
          <div class="uo-stack uo-compact">
            <div class="uo-line uo-title-row">
              <RouterLink class="uo-product-name" :to="{ name: 'product-detail', params: { slug: item.slug } }">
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
            <p v-if="!unpriced(item) && itemStockHint(item)" :class="invalidQuantity(item) ? 'uo-error' : 'uo-note'">{{ itemStockHint(item) }}</p>
            <div class="uo-line uo-quantity-line">
              <div class="uo-qty">
                <button type="button" :disabled="item.quantity <= itemPurchaseMin(item) || itemMaxQuantity(item) === 0"
                  :aria-label="t('unigift.orders.less')" @click="updateQty(item, Math.min(item.quantity - 1, itemMaxQuantity(item)))">
                  <Minus :size="16" aria-hidden="true" />
                </button>
                <input type="number" inputmode="numeric" :aria-label="t('checkout.quantityLabel')" :value="item.quantity"
                  :min="itemPurchaseMin(item)" :max="itemMaxQuantity(item)" :disabled="itemMaxQuantity(item) === 0"
                  @change="handleQtyChange(item, $event)" />
                <button type="button" :disabled="item.quantity >= itemMaxQuantity(item)"
                  :aria-label="t('unigift.orders.more')" @click="updateQty(item, Math.max(item.quantity + 1, itemPurchaseMin(item)))">
                  <Plus :size="16" aria-hidden="true" />
                </button>
              </div>
              <strong>{{ unpriced(item) ? t('unigift.orders.notForSale') : formatSale(itemSubtotalAmount(item), totalCurrency) }}</strong>
            </div>
            <p v-if="quantityWarning(item)" class="uo-error" role="alert">{{ quantityWarning(item) }}</p>
          </div>
        </article>
      </section>
      <aside class="uo-panel uo-stack uo-summary">
        <h2>{{ t('cart.summaryTitle') }}</h2>
        <p class="uo-line"><span>{{ t('cart.itemsCount') }}</span><strong>{{ totalItems }}</strong></p>
        <p class="uo-line uo-total"><span>{{ t('cart.totalLabel') }}</span>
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
