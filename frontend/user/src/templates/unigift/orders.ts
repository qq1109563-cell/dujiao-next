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

type Fulfillment = {
  type?: string
  status?: string
  payload?: string
  payload_line_count?: number
  delivery_data?: object | null
  logistics?: object | null
}

// Automatic deliveries join one secret per unit with a newline. Never reinterpret
// manual notes, truncated previews, multi-item batches or mismatched quantities.
export function deliveryCards(
  fulfillment: Fulfillment,
  items: { quantity?: number; fulfillment_type?: string }[] | undefined,
  lines: string[],
  truncated: boolean,
): string[] {
  if (truncated || lines.length || fulfillment.status !== 'delivered' || fulfillment.type !== 'auto') return []
  if (Object.keys(fulfillment.delivery_data ?? {}).length || Object.keys(fulfillment.logistics ?? {}).length) return []
  if (items?.length !== 1 || items[0]?.fulfillment_type !== 'auto') return []
  const count = fulfillment.payload_line_count
  if (!count || count < 2 || count > 100 || items[0].quantity !== count || typeof fulfillment.payload !== 'string') return []
  const rows = fulfillment.payload.split(/\r?\n/)
  if (rows.length !== count || new Set(rows).size !== count) return []
  if (rows.some(row => !row || row.trim() !== row || /[\r\t\u2028\u2029]/.test(row))) return []
  return rows
}

type OrderStage = { status?: string; fulfillment?: Fulfillment | null; children?: { fulfillment?: Fulfillment | null }[] }

export function orderProgress(order: OrderStage) {
  switch (order.status) {
    case 'pending_payment': return 'pending'
    case 'paid': return 'paid'
    case 'fulfilling': return 'processing'
    case 'partially_delivered': return 'partial'
    case 'completed':
    case 'delivered': {
      const sections = order.children?.length ? order.children : [order]
      if (order.fulfillment && order.fulfillment.status !== 'delivered') return null
      return sections.every(row => row.fulfillment?.status === 'delivered') ? 'delivered' : null
    }
    default: return null
  }
}

const summaryStatuses = new Set(['pending_payment', 'paid', 'fulfilling', 'partially_delivered', 'delivered',
  'completed', 'canceled', 'expired', 'partially_refunded', 'refunded'])

// Allow only the order number, a known status, total and confirmed payment time.
export function supportSummary(
  order: { order_no: string; status: string; currency?: string; total_amount?: string | number; paid_at?: string },
  labels: { order: string; state: string; amount: string; time: string },
  statusLabel: string,
  paidTime: string,
) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(order.order_no || '')) return ''
  const fields = [labels.order + ' ' + order.order_no]
  if (summaryStatuses.has(order.status) && statusLabel) fields.push(labels.state + ' ' + statusLabel)
  if (/^[A-Z]{3}$/.test(order.currency ?? '') && /^\d+(?:\.\d+)?$/.test(String(order.total_amount))) {
    fields.push(labels.amount + ' ' + order.total_amount + ' ' + order.currency)
  }
  if (paidTime && order.paid_at && Number.isFinite(Date.parse(order.paid_at))) fields.push(labels.time + ' ' + paidTime)
  return fields.join('\n')
}
