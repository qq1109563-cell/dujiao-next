import assert from 'node:assert/strict'
import test from 'node:test'
import { deliveryContent, followsDelivery, isStockResponse, orderDestination, paymentDestination, paymentState } from '../src/templates/unigift/orders.ts'

test('receipt and payment links separate guest and member access without including guest credentials', () => {
  const number = 'EXAMPLE&A=B'
  assert.deepEqual(paymentDestination(number, true), { name: 'payment', query: { order_no: number, guest: '1' } })
  assert.deepEqual(paymentDestination(number, false), { name: 'payment', query: { order_no: number } })
  assert.deepEqual(orderDestination(number, true), { name: 'guest-order-detail', params: { order_no: number } })
  assert.deepEqual(orderDestination(number, false), { name: 'order-detail', params: { order_no: number } })
})

test('however old a paid order is, it cannot be paid again or described as expired', () => {
  for (const status of ['paid', 'fulfilling', 'partially_delivered', 'delivered', 'completed', 'partially_refunded', 'refunded', 'unknown']) {
    assert.equal(paymentState(status, true, true), 'receipt')
    assert.equal(paymentState(status, false, false), 'receipt')
  }
  assert.equal(paymentState('canceled', true, true), 'canceled')
  assert.equal(paymentState('expired', false, false), 'expired')
  assert.equal(paymentState('pending_payment', false, false), 'pay')
  assert.equal(paymentState('pending_payment', false, true), 'refresh')
  assert.equal(paymentState('pending_payment', true, true), 'expired')
})

test('only confirmed out-of-stock messages suggest changing an item', () => {
  for (const message of ['卡密库存不足', '卡密庫存不足', 'Insufficient card secret inventory', '人工库存不足', '人工庫存不足', 'Insufficient manual inventory']) {
    assert.equal(isStockResponse(message), true)
  }
  for (const message of ['创建订单失败', 'Insufficient balance', 'timeout', '卡密库存不足？', '']) {
    assert.equal(isStockResponse(message), false)
  }
})

test('refreshes only unfinished orders that can receive another delivery', () => {
  for (const status of ['pending_payment', 'paid', 'fulfilling', 'partially_delivered']) {
    assert.equal(followsDelivery(status), true)
  }
  for (const status of ['expired', 'canceled', 'delivered', 'completed', 'refunded', 'partially_refunded', 'unknown']) {
    assert.equal(followsDelivery(status), false)
  }
})

test('fulfillment data stays unavailable before delivery, even when the response includes a payload', () => {
  const payload = 'EXAMPLE-NOT-A-CARD'
  for (const status of [undefined, '', 'processing', 'pending', 'failed']) {
    assert.equal(deliveryContent({ status, payload }, ['note'], false), '')
    assert.equal(deliveryContent({ status, payload }, [], true), '')
  }
  assert.equal(deliveryContent(undefined, [], false), '')
  const delivered = { status: 'delivered', payload }
  assert.equal(deliveryContent(delivered, [], false), payload)
  assert.equal(deliveryContent(delivered, ['note', 'example'], false), 'note\nexample')
  assert.equal(deliveryContent(delivered, ['note', 'example'], true), payload)
})
