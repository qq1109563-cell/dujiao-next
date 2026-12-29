import test from 'node:test'
import assert from 'node:assert/strict'
import { createPinia } from 'pinia'
import { useCartStore } from '../src/stores/cart.ts'

const product = { productId: 1, skuId: 2, slug: 'test', title: {}, priceAmount: '1.00', quantity: 1 }

test('storage restrictions leave the live cart usable through checkout', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { throw new DOMException('blocked', 'SecurityError') },
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })

  const cart = useCartStore(createPinia())
  cart.addItem(product)
  cart.updateQuantity(1, 3, 2)
  assert.equal(cart.totalItems, 3)
  cart.clear()
  assert.equal(cart.totalItems, 0)
})

test('a failed cart write cannot resurrect the old selection after checkout', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let saved: string | null = JSON.stringify([product])
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => saved,
    setItem() { throw new DOMException('storage full', 'QuotaExceededError') },
    removeItem(key: string) { if (key === 'cart_items') saved = null },
  } })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const cart = useCartStore(createPinia())
  assert.equal(cart.totalItems, 1)
  cart.clear()
  assert.equal(cart.totalItems, 0)
  assert.equal(useCartStore(createPinia()).totalItems, 0)
})

test('auto stock survives cart insertion, reload and snapshot refresh', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let saved: string | null = null
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => saved,
      setItem: (_key: string, value: string) => { saved = value },
    },
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })

  const cart = useCartStore(createPinia())
  cart.addItem({
    ...product,
    fulfillmentType: 'auto', skuAutoStockAvailable: -1, maxPurchaseQuantity: 3,
  })
  assert.equal(cart.items[0]?.skuAutoStockAvailable, -1)

  const restored = useCartStore(createPinia())
  assert.equal(restored.items[0]?.skuAutoStockAvailable, -1)
  for (const stock of [0, 5, -1]) {
    restored.patchItem(1, 2, { skuAutoStockAvailable: stock })
    assert.equal(restored.items[0]?.skuAutoStockAvailable, stock)
    assert.equal(restored.items[0]?.maxPurchaseQuantity, 3)
  }
  restored.addItem({ ...product, paymentChannelIds: [2, 4] })
  assert.deepEqual(restored.items[0]?.paymentChannelIds, [2, 4])
  restored.addItem(product)
  assert.equal(restored.items[0]?.paymentChannelIds, undefined)
})
