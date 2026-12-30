import assert from 'node:assert/strict'
import test from 'node:test'
import { catalogPage } from '../src/templates/unigift/catalogPage.ts'

const mail = { slug: 'mail-plan', price_amount: '39.00' }
const tool = { slug: 'software', is_sold_out: true, price_amount: '19.90' }
const small = { slug: 'apple-gift-card-us-50', price_amount: '364' }
const large = { slug: 'apple-gift-card-us-1000', price_amount: '7400.00' }
const placeholder = { slug: 'apple-gift-card-us-200', price_amount: '200' }

test('catalog sorts only denomination slots without mutating server order or dropping unrelated items', () => {
  const input = [mail, large, { slug: 'apple-gift-card-us-25', price_amount: '180' }, tool, placeholder, small]
  assert.deepEqual(catalogPage(input, 'CNY', false), [mail, small, tool, placeholder, large])
  assert.deepEqual(input, [mail, large, { slug: 'apple-gift-card-us-25', price_amount: '180' }, tool, placeholder, small])
  assert.deepEqual(catalogPage([tool, mail], 'CNY', false), [tool, mail])
})

test('only valid offers on the given page can appear in stock', () => {
  assert.deepEqual(catalogPage([large, mail, placeholder, tool, small], 'CNY', true), [small, mail, large])
  assert.deepEqual(catalogPage([placeholder, tool], 'CNY', true), [])
  assert.deepEqual(catalogPage([placeholder], 'USD', true), [placeholder])
  assert.deepEqual(catalogPage([], 'CNY', false), [])
})
