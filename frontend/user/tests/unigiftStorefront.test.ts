import test from 'node:test'
import assert from 'node:assert/strict'
import { adjacentFace, productKeyword, storefrontCategories, swipeDirection } from '../src/templates/unigift/storefront.ts'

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
