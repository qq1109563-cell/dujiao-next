import test from 'node:test'
import assert from 'node:assert/strict'
import { checkoutQuote, sameCheckoutQuote } from '../src/utils/checkoutQuote.ts'

test('the expected order amount uses integer cents and includes the quoted currency', () => {
  assert.deepEqual(checkoutQuote('1446.1', ' cny '), { expected_currency: 'CNY', expected_total_amount: '1446.10' })
  assert.ok(sameCheckoutQuote(checkoutQuote('1446.00', 'CNY'), checkoutQuote(1446, 'CNY')))
  assert.ok(sameCheckoutQuote(checkoutQuote(0, 'USD'), checkoutQuote('0.00', 'USD')))
})

test('both increases and decreases, including one cent, require a second confirmation', () => {
  const original = checkoutQuote(1446, 'CNY')
  for (const value of [0, 1445.99, 1446.01, 1646]) {
    assert.equal(sameCheckoutQuote(original, checkoutQuote(value, 'CNY')), false)
  }
  assert.equal(sameCheckoutQuote(original, checkoutQuote(1446, 'USD')), false)
})

test('a missing or malformed preview never matches a displayed amount', () => {
  for (const raw of [null, undefined, [], {}, false, '', 'text', '1.001', '-0.00', NaN, Infinity, -1, 1e30]) {
    assert.equal(checkoutQuote(raw, 'CNY'), null)
  }
  assert.equal(checkoutQuote(100, ''), null)
  assert.equal(checkoutQuote(100, 'CNY1'), null)
  assert.equal(sameCheckoutQuote(null, null), false)
  assert.equal(sameCheckoutQuote(checkoutQuote('0', 'USD'), null), false)
})
