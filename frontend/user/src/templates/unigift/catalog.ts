import { amountToCents, centsToAmount } from '../../utils/money.ts'
import { resolveSkuAvailableStock } from '../../utils/publicStock.ts'
import { isDetailPriceHidden } from '../../utils/detailPrice.ts'

export type Product = Record<string, any> & { slug: string }
type Offer = { slug?: string; price_amount?: string | number }

// The storefront intentionally carries one fixed Apple US denomination set.
// A missing listing stays missing. We never synthesize a product to fill a gap.
export const APPLE_FACES = [5, 10, 20, 50, 100, 200, 500, 1000] as const
const APPLE_FACE_SET = new Set<number>(APPLE_FACES)

export function isAppleGiftCardSlug(slug: unknown): boolean {
  return typeof slug === 'string' && /^apple-gift-card-us-/i.test(slug)
}

// Keep each denomination's independent ID, URL, stock and terms. Never infer a
// region from the title, display language, price or position in the catalog.
export function appleFace(item?: Offer | null): number | null {
  const id = /^apple-gift-card-us-([1-9][0-9]{0,5})$/.exec(item?.slug ?? '')
  const face = id ? Number(id[1]) : null
  return face !== null && APPLE_FACE_SET.has(face) ? face : null
}

export function sortFamily(items: Product[]): Product[] {
  const family = new Map<number, Product>()
  for (const item of items) {
    const face = appleFace(item)
    if (face && !family.has(face)) family.set(face, item)
  }
  return [...family.entries()].sort(([a], [b]) => a - b).map(([, item]) => item)
}

type AppleFamilyLoader = () => Promise<{ data: { data?: Product[] } }>

async function requestAppleFamily() {
  const { productAPI } = await import('../../api/product')
  return productAPI.list({ search: 'Apple Gift Card', page: 1, page_size: 100 })
}

// Share only an active public catalog request within this storefront instance.
// No account data, credentials or resolved responses are kept in this loader.
export function createFamilyLoader(load: AppleFamilyLoader = requestAppleFamily) {
  let pending: Promise<Product[]> | undefined
  const invalidate = () => { pending = undefined }
  function fetch() {
    if (pending) return pending
    const request = load().then(result => sortFamily(result.data.data ?? []))
    pending = request
    const release = () => { if (pending === request) invalidate() }
    void request.then(release, release)
    return request
  }
  return { fetch, invalidate }
}

// This store's original US listings have a 1:1 CNY placeholder. This UI guard
// cannot replace setting the real SKU prices on the server before adding stock.
export function hidePrice(product: Offer, currency: string): boolean {
  const face = appleFace(product)
  if (!face) return false
  const value = amountToCents(product.price_amount)
  return value === null || value <= 0 || (currency.toUpperCase() === 'CNY' && value === face * 100)
}

export function offerState(item: Product, currency: string): 'pending' | 'out' | 'ready' {
  if (hidePrice(item, currency)) return 'pending'
  const active = Array.isArray(item.skus) ? item.skus.filter((sku: any) => sku.is_active !== false) : null
  const priced = active?.filter((sku: any) => !isDetailPriceHidden(item, sku, currency, hidePrice))
  if (active?.length && !priced?.length) return 'pending'
  if (item.is_sold_out || item.stock_status === 'out_of_stock') return 'out'
  if (priced && !priced.some((sku: any) => {
    if (sku.is_sold_out || sku.stock_status === 'out_of_stock') return false
    const stock = resolveSkuAvailableStock(item, sku)
    return stock === null || stock >= Math.max(1, Number(item.min_purchase_quantity) || 1)
  })) return 'out'
  return 'ready'
}

export function chooseFace(items: Product[], slug: string, currency: string): Product | undefined {
  return items.find(item => item.slug === slug) ?? items.find(item => offerState(item, currency) === 'ready') ?? items[0]
}

export function formatSale(amount: unknown, currency: string): string {
  const cents = amountToCents(amount)
  if (cents === null) return '—'
  const prefix = currency === 'CNY' ? '¥' : currency === 'USD' ? 'US$' : currency + ' '
  const [major, minor] = centsToAmount(cents).split('.')
  return prefix + Number(major).toLocaleString('en-US') + '.' + minor
}

export function safeLink(value: unknown): string {
  if (typeof value !== 'string' || /[\s\\]|%0[ad]/i.test(value)) return ''
  if (/^mailto:[^@:?]+@[^@:?]+$/i.test(value) || /^tel:\+?[0-9-]+$/i.test(value)) return value
  if (!/^https?:\/\//i.test(value)) return ''
  try {
    const url = new URL(value)
    return !url.username && !url.password ? url.href : ''
  } catch {
    return ''
  }
}

export function supportLink(config: any): string {
  const contact = config?.contact
  const links = Array.isArray(config?.footer_links) ? config.footer_links : []
  return safeLink(contact?.support_url) || safeLink(contact?.telegram) || safeLink(contact?.whatsapp) ||
    (contact?.email && safeLink('mailto:' + contact.email)) ||
    safeLink(links.find((link: any) => link?.url?.startsWith?.('mailto:'))?.url)
}
