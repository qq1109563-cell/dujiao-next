import test from 'node:test'
import assert from 'node:assert/strict'
import { findRestocked, readWatches, refreshWatched, WATCH_INTERVAL } from '../src/templates/unigift/watchlist.ts'

const slug = 'apple-gift-card-us-200'
const item = { slug, price_amount: 1446, fulfillment_type: 'auto', stock_status: 'in_stock', skus: [{ is_active: true, price_amount: 1446, auto_stock_available: 3 }] }
test('subscriptions accept only distinct public US Apple slugs even after corrupt storage', () => {
  for (const raw of [null, 'broken', 'false', '{}']) assert.deepEqual(readWatches(raw), [])
  assert.deepEqual(readWatches(JSON.stringify([slug, null, 'us-50', slug, false, {}, 'apple-gift-card-us-0'])), [slug])
  assert.equal(WATCH_INTERVAL, 3 * 60 * 1000)
})
test('restock notification requires both a real price and a purchasable SKU', () => {
  assert.equal(findRestocked([item], [], 'CNY').length, 0)
  const unpriced = { ...item, skus: [{ is_active: true, auto_stock_available: 3 }] }
  assert.deepEqual(findRestocked([unpriced], [slug], 'CNY'), [])
  for (const changes of [{price_amount:200}, {is_sold_out:true}, {stock_status:'out_of_stock'}, {skus:[]}, {skus:[{is_active:true,auto_stock_available:0}]}]) {
    assert.equal(findRestocked([{ ...item, ...changes }], [slug], 'CNY').length, 0)
  }
  assert.deepEqual(findRestocked([item], [slug], 'CNY'), [item])
})

test('stock updates keep the selected page, unrelated items and newer listing IDs intact', () => {
  const pending = { ...item, id: 2, price_amount: 200 }
  const updated = { ...item, id: 2 }
  const other = { slug: 'apple-gift-card-us-50', id: 1, price_amount: 50 }
  const page = [other, pending]
  const latest = [updated, { ...other, price_amount: 350 }, { slug: 'apple-gift-card-us-500', id: 3 }]
  assert.deepEqual(refreshWatched(page, latest, [slug]), [other, updated])
  assert.deepEqual(refreshWatched(page, latest, []), page)
  assert.deepEqual(refreshWatched(page, [{ ...updated, id: 77 }], [slug]), page)
  assert.equal(pending.price_amount, 200)
})

test('watch list rejects a slug outside the eight fixed Apple faces', () => {
  assert.deepEqual(readWatches(JSON.stringify([
    'apple-gift-card-us-5', 'apple-gift-card-us-10', 'apple-gift-card-us-20',
    'apple-gift-card-us-50', 'apple-gift-card-us-100', 'apple-gift-card-us-200',
    'apple-gift-card-us-500', 'apple-gift-card-us-1000', 'apple-gift-card-us-25',
  ])), [
    'apple-gift-card-us-5', 'apple-gift-card-us-10', 'apple-gift-card-us-20',
    'apple-gift-card-us-50', 'apple-gift-card-us-100', 'apple-gift-card-us-200',
    'apple-gift-card-us-500', 'apple-gift-card-us-1000',
  ])
})
