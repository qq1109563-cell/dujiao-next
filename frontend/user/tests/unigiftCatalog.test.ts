import assert from 'node:assert/strict'
import test from 'node:test'
import { appleFace, sortFamily, hidePrice, formatSale, supportLink, safeLink, chooseFace, offerState } from '../src/templates/unigift/catalog.ts'

const apple = (value: number, stock = false) => ({ slug: 'apple-gift-card-us-' + value, price_amount: String(value * 7), is_sold_out: !stock })

test('only US Apple product slugs form a family, ordered by numeric value', () => {
  const family = sortFamily([apple(1000), apple(50), apple(10), apple(5), apple(20), apple(25), apple(5000), {slug:'other'}, apple(100), apple(50)])
  assert.deepEqual(family.map(appleFace), [5, 10, 20, 50, 100, 1000])
  for (const slug of ['apple-gift-card-uk-50', 'apple-gift-card-us-50-code', 'apple-gift-card-us-050', 'apple-gift-card-us-0', 'apple-gift-card-us-25', 'apple-gift-card-us-5000']) {
    assert.equal(appleFace({slug}), null)
  }
  assert.equal(appleFace(null), null)
})

test('choose an eligible card, keep user choice, and never invent products', () => {
  const cards = [apple(50), apple(100,true), apple(200,true)]
  assert.equal(chooseFace(cards, '', 'CNY'), cards[1])
  assert.equal(chooseFace(cards, cards[0]!.slug, 'CNY'), cards[0])
  cards[1]!.price_amount = '100.00'
  assert.equal(chooseFace(cards, 'gone', 'CNY'), cards[2])
  assert.equal(chooseFace([], '', 'CNY'), undefined)
})

test('protect unpriced US cards without treating a USD face value as the CNY price of other items', () => {
  for (const n of [5, 10, 20, 50, 100, 200, 500, 1000]) {
    for (const invalid of [n, n + '.00', 0, '', -1, undefined, 'NaN']) {
      assert.equal(hidePrice({ ...apple(n), price_amount: invalid }, 'CNY'), true)
    }
    assert.equal(hidePrice({ ...apple(n), price_amount: n }, 'USD'), false)
    assert.equal(hidePrice(apple(n), 'CNY'), false)
  }
  assert.equal(hidePrice({slug:'unrelated',price_amount:0}, 'CNY'), false)
  assert.equal(formatSale(1499.5, 'CNY'), '¥1,499.50')
  assert.equal(formatSale('0.03', 'USD'), 'US$0.03')
  assert.equal(formatSale(null, 'CNY'), '—')
})

test('contact links accept the configured public channels only', () => {
  for (const invalid of ['javascript:alert(1)', 'data:text/plain,x', '//example.org', 'https://me@example.org/', 'mailto:a%0ab@test.com']) {
    assert.equal(safeLink(invalid), '')
  }
  assert.equal(supportLink({contact:{telegram:'https://t.me/demo?start=shop'}}),'https://t.me/demo?start=shop')
  assert.equal(supportLink({footer_links:[{url:'mailto:test@example.org'}]}),'mailto:test@example.org')
  assert.equal(supportLink(null),'')
})

test('the home page and alternatives consider actual SKU stock, hidden quantities, minimum and pending prices', () => {
  const item = { ...apple(100, true), fulfillment_type: 'auto', min_purchase_quantity: 2 }
  const state = (sku: object) => offerState({ ...item, skus: [{ is_active: true, price_amount: item.price_amount, ...sku }] }, 'CNY')
  assert.equal(state({ auto_stock_available: 3, price_amount: undefined }), 'pending')
  assert.equal(state({ auto_stock_available: 3, price_amount: null }), 'pending')
  assert.equal(state({ auto_stock_available: 1 }), 'out')
  assert.equal(state({ auto_stock_available: 3, is_sold_out: true }), 'out')
  assert.equal(state({ auto_stock_available: 3, price_amount: '100' }), 'pending')
  assert.equal(state({ auto_stock_available: 3, is_active: false }), 'out')
  assert.equal(state({ auto_stock_available: -1 }), 'ready')
  assert.equal(state({ stock_status: 'low_stock', stock_quantity_hidden: true }), 'ready')
  assert.equal(state({ stock_status: 'out_of_stock', stock_quantity_hidden: true }), 'out')
})

test('home fallback keeps a selected card when every visible amount is unavailable', () => {
  const pending = { ...apple(50, true), price_amount: '50' }
  const soldOut = apple(100)
  const cards = [pending, soldOut]
  assert.equal(offerState(pending, 'CNY'), 'pending')
  assert.equal(offerState(soldOut, 'CNY'), 'out')
  assert.equal(chooseFace(cards, '', 'CNY'), pending)
})
