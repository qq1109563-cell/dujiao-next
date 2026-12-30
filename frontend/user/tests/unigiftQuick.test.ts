import test from 'node:test'
import assert from 'node:assert/strict'
import { quickSelection, shareArt } from '../src/templates/unigift/cardActions.ts'

const sku = { id: 6, price_amount: '1446.00', auto_stock_available: 4, is_active: true }
const product = { id: 3, slug: 'apple-gift-card-us-200', price_amount: '1446.00', purchase_type: 'guest', fulfillment_type: 'auto', skus: [sku] }
const context = { currency: 'CNY', walletOnly: false, authenticated: false, miniApp: false }
test('one-card shortcut never chooses a variant for the buyer or skips a required sign-in', () => {
  assert.deepEqual(quickSelection(product, context), { buy: '1', sku: '6', qty: '1' })
  for (const changes of [{ skus: [] }, { skus: [sku, { ...sku, id: 8 }] }, { id: 0 }, { min_purchase_quantity: 2 },
    { slug: 'different' }, { price_amount: '200' }, { is_sold_out: true }, { purchase_type: 'member' }, { fulfillment_type: 'manual' }]) {
    assert.equal(quickSelection({ ...product, ...changes }, context), null)
  }
  for (const changes of [{ price_amount: '200' }, { price_amount: undefined }, { price_amount: null }, { is_active: false }, { auto_stock_available: 0 }, { id: -1 }]) {
    assert.equal(quickSelection({ ...product, skus: [{ ...sku, ...changes }] }, context), null)
  }
  assert.equal(quickSelection(product, { ...context, miniApp: true }), null)
  assert.equal(quickSelection(product, { ...context, walletOnly: true }), null)
  assert.ok(quickSelection({ ...product, purchase_type: 'member' }, { ...context, authenticated: true }))
})
test('sharing uses only existing covers and honors shop and product overrides', () => {
  const original = '/uploads/store/apple-gift-card.png'
  for (const n of [5, 10, 20, 50, 100, 200, 500, 1000]) {
    assert.equal(shareArt('MXS Store', 'apple-gift-card-us-' + n, original), '/mxs/us-' + n + '.png')
  }
  assert.equal(shareArt('MXS Store', product.slug, '/custom.png'), '/custom.png')
  assert.equal(shareArt('Another store', product.slug, original), original)
  assert.equal(shareArt('MXS Store', 'apple-gift-card-us-25', original), original)
  assert.equal(shareArt('MXS Store', '', '/uploads/store/unigift-192.png'), '/mxs/store.png')
})
