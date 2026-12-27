export function paymentDestination(orderNo: string, guest: boolean) {
  return { name: 'payment', query: { order_no: orderNo, ...(guest ? { guest: '1' } : {}) } }
}

export function orderDestination(orderNo: string, guest: boolean) {
  return { name: guest ? 'guest-order-detail' : 'order-detail', params: { order_no: orderNo } }
}

export function followsDelivery(status: string) {
  return ['pending_payment', 'paid', 'fulfilling', 'partially_delivered'].includes(status)
}

// The transport currently sends localized text for both of these 400 errors.
// Never infer a stock change from an unrelated payment or network failure.
const stockMessages = new Set([
  '卡密库存不足', '卡密庫存不足', 'Insufficient card secret inventory',
  '人工库存不足', '人工庫存不足', 'Insufficient manual inventory',
])
export function isStockResponse(message: string) {
  return stockMessages.has(message.trim())
}

export function paymentState(status: string, orderExpired: boolean, paymentExpired: boolean) {
  if (status === 'canceled') return 'canceled'
  if (status === 'expired') return 'expired'
  if (status !== 'pending_payment') return 'receipt'
  if (orderExpired) return 'expired'
  return paymentExpired ? 'refresh' : 'pay'
}

export function deliveryContent(
  fulfillment: { status?: string; payload?: string } | undefined,
  lines: string[],
  truncated: boolean,
) {
  if (fulfillment?.status !== 'delivered') return ''
  if (!truncated && lines.length) return lines.join('\n')
  return typeof fulfillment.payload === 'string' ? fulfillment.payload : ''
}
