import test from 'node:test'
import assert from 'node:assert/strict'
import { isDetailPriceHidden } from '../src/utils/detailPrice.ts'
import { resolveDirectBuy } from '../src/utils/directBuy.ts'
import { hidePrice as policy } from '../src/templates/unigift/catalog.ts'

const item = Object.freeze({ slug: 'apple-gift-card-us-200', price_amount: '1420.00' })

test('price policy is opt-in and accepts an empty detail during navigation', () => {
  assert.equal(isDetailPriceHidden(null, null, 'CNY', policy), false)
  assert.equal(isDetailPriceHidden({ ...item, price_amount: '200' }, null, 'CNY'), false)
  assert.equal(isDetailPriceHidden(item, null, 'CNY', policy), false)
  assert.equal(isDetailPriceHidden(item, {}, 'CNY', policy), true)
  assert.equal(isDetailPriceHidden(item, {}, 'CNY'), false)
  assert.equal(isDetailPriceHidden({ slug: 'other', price_amount: 200 }, {}, 'CNY', policy), false)
  assert.equal(isDetailPriceHidden(item, { price_amount: 200 }, 'USD', policy), false)
  assert.equal(isDetailPriceHidden({ slug: 'other', price_amount: 200 }, null, 'CNY', policy), false)
})

test('an unverified catalog price or variant blocks an offer without changing the public item', () => {
  assert.equal(isDetailPriceHidden({ ...item, price_amount: '200.00' }, { price_amount: 1420 }, 'CNY', policy), true)
  assert.equal(isDetailPriceHidden(item, { price_amount: '200' }, 'CNY', policy), true)
  assert.equal(isDetailPriceHidden(item, { price_amount: '0.00' }, 'CNY', policy), true)
  assert.equal(isDetailPriceHidden(item, { price_amount: 'bad' }, 'CNY', policy), true)
  assert.equal(isDetailPriceHidden(item, { price_amount: '1420.00' }, 'CNY', policy), false)
  assert.equal(item.price_amount, '1420.00')
})

test('the requested direct-buy SKU can differ from the default selection and has its own price gate', () => {
  const skus = [
    { id: 1, price_amount: '1420.00', is_active: true, auto_stock_available: 2 },
    { id: 2, price_amount: '200.00', is_active: true, auto_stock_available: 2 },
  ]
  const product = { ...item, id: 3, skus, fulfillment_type: 'auto', purchase_type: 'guest' }
  const direct = resolveDirectBuy({ buy: '1', sku: '2', price: '1420' }, product, {
    slug: product.slug, authenticated: false, walletOnly: false, miniApp: false,
  })
  assert.ok(direct && 'skuId' in direct)
  const selected = product.skus.find(sku => sku.id === direct.skuId)
  assert.equal(isDetailPriceHidden(product, selected, 'CNY', policy), true)
  assert.equal(isDetailPriceHidden(product, skus[0], 'CNY', policy), false)
})
