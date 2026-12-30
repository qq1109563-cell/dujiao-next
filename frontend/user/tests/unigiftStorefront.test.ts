import test from 'node:test'
import assert from 'node:assert/strict'
import { adjacentFace, matchingFaces, productKeyword, storefrontCategories, swipeDirection } from '../src/templates/unigift/storefront.ts'

test('Chinese card shortcuts find the US family without reinterpreting other regions or products', () => {
  for (const word of ['苹果卡', '苹果礼品卡', '美区卡', '美國卡', '美國區卡', '美區蘋果禮品卡', 'Apple 礼品卡', 'Apple 禮品卡', 'Apple Gift Card', 'apple gift card', 'US Apple Gift Card', '美国区 Apple Gift Card']) {
    assert.equal(productKeyword(word), 'Apple Gift Card', word)
  }
  for (const word of ['美区苹果卡 ２００美元', '苹果礼品卡 US$200', '200 美元 蘋果卡', '美区卡$200']) {
    assert.equal(productKeyword(word), '200', word)
  }
  for (const word of ['日区苹果卡', '苹果卡 500元', '苹果手机', '礼品卡余额', '苹果卡退款', 'iTunes 50', 'US$200 gift card']) {
    assert.equal(productKeyword(word), word)
  }
})

const categories = [{ id: 4, slug: 'tools' }, { id: 2, slug: 'mail', parent_id: 4 }, { id: 1, slug: 'cards' }]
const items = [{ slug: 'a', category: { id: 1 } }, { slug: 'b', category_id: 2 }]
test('homepage categories preserve parents, order and categories on other pages', () => {
  assert.deepEqual(storefrontCategories(categories, items, 2), categories)
  assert.deepEqual(storefrontCategories(categories, items.slice(0, 1), 1), [categories[2]])
  assert.deepEqual(storefrontCategories(categories, items.slice(0, 1), 23), categories)
  assert.deepEqual(storefrontCategories([...categories, ...categories, { id: 2, slug: '../foo' }], items, 2), categories)
})
test('the card deck wraps both ways without showing a non-existent amount', () => {
  assert.equal(adjacentFace(items, 'b', 1)?.slug, 'a')
  assert.equal(adjacentFace(items, 'a', -1)?.slug, 'b')
  assert.equal(adjacentFace(items, 'missing', 1), undefined)
  assert.equal(adjacentFace(items.slice(0, 1), 'a', -1), undefined)
})
test('vertical scrolling and taps do not switch the selected denomination', () => {
  assert.equal(swipeDirection(24, 0), 0)
  assert.equal(swipeDirection(62, -55), 0)
  assert.equal(swipeDirection(120, 20), -1)
  assert.equal(swipeDirection(-52, 0), 1)
})
test('currency prefixes are optional on face values, other terms stay intact', () => {
  for (const value of ['US$200', '$ 200', ' US $200 ', '200']) assert.equal(productKeyword(value), '200')
  for (const value of ['US$200 gift card', '邮箱', '20.99', '10 GB']) assert.equal(productKeyword(value), value)
})

test('English Apple Gift Card aliases preserve denomination searches', () => {
  for (const [term, expected] of [
    ['Apple Gift Card $50', '50'],
    ['Apple Gift Card 50', '50'],
    ['$50 Apple Gift Card', '50'],
    ['50 Apple Gift Card', '50'],
    ['US$100 Apple Gift Card', '100'],
    ['US 100 Apple Gift Card', '100'],
    ['100 US Apple Gift Card', '100'],
    ['Apple Gift Card US', 'Apple Gift Card'],
    ['US Apple Gift Card', 'Apple Gift Card'],
    ['Apple Gift Card US 200', '200'],
    ['200 Apple Gift Card US', '200'],
    ['Apple Gift Card USD 200', '200'],
    ['Apple Gift Card 500 美元', '500'],
    ['美區蘋果禮品卡 50 美元', '50'],
    ['50 美元 蘋果禮品卡', '50'],
  ]) {
    assert.equal(productKeyword(term), expected, term)
  }
  for (const term of ['US$200 gift card', 'Apple Gift Card refund']) {
    assert.equal(productKeyword(term), term, term)
  }
})

test('whole dollar searches support localized and pasted amounts without rewriting ambiguous input', () => {
  for (const term of ['USD 200', '200 USD', '２００美元', 'ＵＳ＄２００', '200 美元', '200美金', '美元 200', 'US 200', '200 US', '200 US$', 'US$ 200', 'US$200.00']) {
    assert.equal(productKeyword(term), '200', term)
  }
  for (const term of ['$1,000', '1,000 美元', 'USD 1,000.00', '１，０００']) assert.equal(productKeyword(term), '1000')
  for (const term of ['USD 0', '200.50', 'US$200 gift card', '50,00', '€200', 'ABC-200', '１０ GB', '1.00.00', 'USD 50 USD', 'Apple Gift Card US refund', 'refund 50 Apple Gift Card']) {
    assert.equal(productKeyword(term), term, term)
  }
})

test('search distinguishes $5/$50/$500, $10/$100/$1000 and $20/$200 without hiding partial or paged results', () => {
  const values = [5, 10, 20, 50, 100, 200, 500, 1000].map(n => ({ slug: 'apple-gift-card-us-' + n }))
  for (const product of values) {
    const query = product.slug.split('-').pop()!
    assert.deepEqual(matchingFaces(values, 'US$' + query, values.length), [product])
  }
  const others = { slug: 'other' }
  assert.deepEqual(matchingFaces([...values, others], '50 美元', values.length + 1), [values[3], others])
  for (const value of ['15', '25', 'Apple', '', '50.50', 'text 50']) assert.equal(matchingFaces(values, value, values.length), values)
  assert.equal(matchingFaces(values, '100', values.length + 1), values)
})
