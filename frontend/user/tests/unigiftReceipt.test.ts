import test from 'node:test'
import assert from 'node:assert/strict'
import { deliveryCards, orderProgress, supportSummary } from '../src/templates/unigift/orders.ts'

const items = [{ quantity: 2, fulfillment_type: 'auto' }]
const delivery = { type: 'auto', status: 'delivered', payload: 'A-01\r\nB-02', payload_line_count: 2 }

test('copy per card requires a complete, confirmed automatic batch and one line per unit', () => {
  assert.deepEqual(deliveryCards(delivery, items, [], false), ['A-01', 'B-02'])
  assert.deepEqual(deliveryCards(delivery, items, [], true), [])
  assert.deepEqual(deliveryCards(delivery, items, ['note'], false), [])
  for (const change of [
    { type: 'manual' }, { status: 'pending' }, { payload: 'A\n' }, { payload: 'A\n B ' },
    { payload: 'A\nA' }, { payload_line_count: 3 }, { payload_line_count: undefined },
    { delivery_data: { note: 'note' } }, { payload: 'A\nB\nC' }, { payload: 'A\nB\rC' },
  ]) assert.deepEqual(deliveryCards({ ...delivery, ...change }, items, [], false), [])
  for (const rows of [[], [items[0]!,items[0]!], [{ quantity: 2, fulfillment_type: 'manual' }], [{ quantity: 1, fulfillment_type: 'auto' }]]) {
    assert.deepEqual(deliveryCards(delivery, rows, [], false), [])
  }
})

test('order milestones only represent confirmed status and never assume delivery on refunds', () => {
  assert.equal(orderProgress({ status: 'pending_payment' }), 'pending')
  assert.equal(orderProgress({ status: 'paid' }), 'paid')
  assert.equal(orderProgress({ status: 'fulfilling' }), 'processing')
  assert.equal(orderProgress({ status: 'partially_delivered' }), 'partial')
  assert.equal(orderProgress({ status: 'delivered', fulfillment: delivery }), 'delivered')
  assert.equal(orderProgress({ status: 'completed', children: [{ fulfillment: delivery }] }), 'delivered')
  assert.equal(orderProgress({ status: 'completed', children: [{ fulfillment: delivery }, {}] }), null)
  assert.equal(orderProgress({ status: 'completed' }), null)
  for (const status of ['partially_refunded','refunded','expired','canceled','unknown']) {
    assert.equal(orderProgress({ status, fulfillment: delivery }), null)
  }
})

test('support summary omits sensitive fields, arbitrary free text and malformed values', () => {
  const order = { order_no: 'EXAMPLE-123', status: 'paid', total_amount: '58.24', currency: 'CNY',
    paid_at: '2026-12-27T12:30:00Z', guest_email: 'EXAMPLE-PRIVATE', fulfillment: delivery,
    items: [{ manual_form_submission: 'A-01', title: 'B-02' }], url: 'https://example.invalid' }
  const labels = { order: 'Order', state: 'State', amount: 'Total', time: 'Paid at' }
  const row = supportSummary(order, labels, 'Paid', '12:30')
  assert.equal(row, 'Order EXAMPLE-123\nState Paid\nTotal 58.24 CNY\nPaid at 12:30')
  assert.equal(supportSummary({ ...order, order_no: 'A\nB' }, labels, 'Paid', '12:30'), '')
  assert.equal(supportSummary({ ...order, status: 'unexpected', total_amount: 'NOT_AMOUNT', currency: 'N/A', paid_at: 'bad' }, labels, 'unexpected', 'bad'), 'Order EXAMPLE-123')
})
