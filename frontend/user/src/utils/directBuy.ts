import { resolveSkuAvailableStock } from './publicStock.ts'

interface DirectBuyContext {
  slug: string
  authenticated: boolean
  walletOnly: boolean
  miniApp: boolean
}

interface DirectBuyProduct {
  id: number
  slug: string
  purchase_type: string
  is_sold_out?: boolean
  stock_status?: string
  min_purchase_quantity?: number
  max_purchase_quantity?: number
  skus?: Array<{ id: number; is_active: boolean; is_sold_out?: boolean; stock_status?: string }>
}

type DirectBuyResult = { skuId: number; quantity: number } | { error: string; count?: number } | null

const positiveInteger = (value: unknown) => {
  if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value)) return null
  const number = Number(value)
  return Number.isSafeInteger(number) ? number : null
}

// A link only requests a variant and a quantity. Price and stock come from the current product response.
export function resolveDirectBuy(
  query: Record<string, unknown>, product: DirectBuyProduct, context: DirectBuyContext,
): DirectBuyResult {
  if (query.buy === undefined) return null
  const invalid = { error: 'productDetail.invalidBuyLink' }
  const quantity = query.qty === undefined ? 1 : positiveInteger(query.qty)
  const requested = positiveInteger(query.sku)
  if (query.buy !== '1' || !quantity || (query.sku !== undefined && !requested)) return invalid
  if (!Number.isSafeInteger(product.id) || product.id <= 0 || product.slug !== context.slug) return invalid
  if (context.miniApp) return { error: 'productDetail.buyLinkUnavailable' }
  if (product.purchase_type !== 'guest' && product.purchase_type !== 'member') return invalid
  if (!context.authenticated && (product.purchase_type === 'member' || context.walletOnly)) {
    return { error: 'productDetail.loginToBuy' }
  }
  const active = Array.isArray(product.skus) ? product.skus.filter(sku => sku?.is_active === true) : []
  if (active.length > 1 && !requested) return { error: 'productDetail.skuRequired' }
  const sku = requested ? active.find(row => row.id === requested) : active[0]
  if (!sku || !Number.isSafeInteger(sku.id) || sku.id <= 0) return invalid
  const available = resolveSkuAvailableStock(product, sku)
  if (product.is_sold_out || product.stock_status === 'out_of_stock' ||
      sku.is_sold_out || sku.stock_status === 'out_of_stock' || available === 0) {
    return { error: 'productDetail.stockUnavailable' }
  }
  const min = product.min_purchase_quantity || 1
  const max = product.max_purchase_quantity || 0
  if (quantity < min) return { error: 'cart.minPurchaseNotMet', count: min }
  if (max > 0 && quantity > max) return { error: 'productDetail.addCartLimitExceeded', count: max }
  if (available !== null && quantity > available) {
    return { error: 'productDetail.addCartStockExceeded', count: available }
  }
  return { skuId: sku.id, quantity }
}
