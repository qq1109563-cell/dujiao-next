import test from 'node:test'
import assert from 'node:assert/strict'
import { adjacentFace, matchingFaces, productKeyword, storefrontCategories, swipeDirection } from '../src/templates/unigift/storefront.ts'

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

test('whole dollar searches support localized and pasted amounts without rewriting ambiguous input', () => {
  for (const term of ['USD 200', '200 USD', '２００美元', 'ＵＳ＄２００', '200 美元', '200美金', 'US$200.00']) {
    assert.equal(productKeyword(term), '200', term)
  }
  for (const term of ['$1,000', '1,000 美元', 'USD 1,000.00', '１，０００']) assert.equal(productKeyword(term), '1000')
  for (const term of ['USD 0', '200.50', 'US$200 gift card', '50,00', '€200', 'ABC-200', '１０ GB', '1.00.00', 'USD 50 USD']) {
    assert.equal(productKeyword(term), term, term)
  }
})

test('search distinguishes $50 from $500 and $100 from $1000 without hiding partial or paged results', () => {
  const values = [50, 100, 200, 500, 1000].map(n => ({ slug: 'apple-gift-card-us-' + n }))
  for (const product of values) {
    const query = product.slug.split('-').pop()!
    assert.deepEqual(matchingFaces(values, 'US$' + query, 5), [product])
  }
  const others = { slug: 'other' }
  assert.deepEqual(matchingFaces([...values, others], '50 美元', 6), [values[0], others])
  for (const value of ['5', '10', 'Apple', '', '50.50', 'text 50']) assert.equal(matchingFaces(values, value, 5), values)
  assert.equal(matchingFaces(values, '100', 6), values)
})
