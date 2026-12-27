import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveDirectBuy } from '../src/utils/directBuy.ts'

const sku = { id: 12, is_active: true, stock_status: 'in_stock', auto_stock_available: 4 }
const product = {
  id: 3, slug: 'card', purchase_type: 'guest', fulfillment_type: 'auto',
  min_purchase_quantity: 0, max_purchase_quantity: 3, skus: [sku],
}
const request = { buy: '1', qty: '2' }
const guest = { slug: 'card', authenticated: false, walletOnly: false, miniApp: false }

test('regular details do not start checkout and URL values never set prices or redirects', () => {
  assert.equal(resolveDirectBuy({ qty: '1', sku: '12' }, product, guest), null)
  assert.deepEqual(resolveDirectBuy({ buy: '1' }, product, guest), { skuId: 12, quantity: 1 })
  const query = { ...request, price: '0.01', product_id: '71', redirect: 'https://example.invalid/' }
  assert.deepEqual(resolveDirectBuy(query, product, guest), { skuId: 12, quantity: 2 })
})

test('invalid, duplicated or lossy numeric parameters are not coerced or silently clamped', () => {
  for (const value of ['', null, '0', '01', '-1', '+1', ' 1', '1.1', '2e1', '0x2', '10x', '9007199254740993', ['1', '1']]) {
    for (const key of ['buy', 'qty', 'sku']) {
      assert.deepEqual(resolveDirectBuy({ ...request, [key]: value }, product, guest), { error: 'productDetail.invalidBuyLink' })
    }
  }
})

test('direct checkout only accepts the requested product and an unambiguous active SKU', () => {
  const second = { ...sku, id: 15 }
  const variants = { ...product, skus: [sku, second] }
  assert.deepEqual(resolveDirectBuy(request, variants, guest), { error: 'productDetail.skuRequired' })
  assert.deepEqual(resolveDirectBuy({ ...request, sku: '15' }, variants, guest), { skuId: 15, quantity: 2 })
  for (const invalid of [{ ...product, slug: 'other' }, { ...product, id: 0 },
    { ...product, skus: [sku, { ...second, is_active: false }] }, { ...product, skus: [] }, product]) {
    assert.deepEqual(resolveDirectBuy({ ...request, sku: '15' }, invalid, guest), { error: 'productDetail.invalidBuyLink' })
  }
})

test('respect account permissions and never start direct checkout in a Telegram Mini App', () => {
  const member = { ...product, purchase_type: 'member' }
  assert.deepEqual(resolveDirectBuy(request, member, guest), { error: 'productDetail.loginToBuy' })
  assert.deepEqual(resolveDirectBuy(request, product, { ...guest, walletOnly: true }), { error: 'productDetail.loginToBuy' })
  assert.deepEqual(resolveDirectBuy(request, member, { ...guest, authenticated: true }), { skuId: 12, quantity: 2 })
  assert.deepEqual(resolveDirectBuy(request, product, { ...guest, miniApp: true }), { error: 'productDetail.buyLinkUnavailable' })
})

test('check min, max and the requested stock independently, without substituting a different variant', () => {
  assert.deepEqual(resolveDirectBuy(request, { ...product, min_purchase_quantity: 3 }, guest), { error: 'cart.minPurchaseNotMet', count: 3 })
  assert.deepEqual(resolveDirectBuy({ buy: '1', qty: '4' }, product, guest), { error: 'productDetail.addCartLimitExceeded', count: 3 })
  for (const sold of [
    { ...product, is_sold_out: true }, { ...product, stock_status: 'out_of_stock' },
    { ...product, skus: [{ ...sku, is_sold_out: true }] },
    { ...product, skus: [{ ...sku, auto_stock_available: 0 }, { ...sku, id: 15 }] },
    { ...product, stock_quantity_hidden: true, skus: [{ ...sku, stock_status: 'out_of_stock' }] },
  ]) {
    assert.deepEqual(resolveDirectBuy({ ...request, sku: '12' }, sold, guest), { error: 'productDetail.stockUnavailable' })
  }
  assert.deepEqual(resolveDirectBuy(request, { ...product, skus: [{ ...sku, auto_stock_available: 1 }] }, guest),
    { error: 'productDetail.addCartStockExceeded', count: 1 })
  for (const item of [{ ...product, stock_quantity_hidden: true }, { ...product, skus: [{ ...sku, auto_stock_available: -1 }] }]) {
    assert.deepEqual(resolveDirectBuy(request, item, guest), { skuId: 12, quantity: 2 })
  }
})
