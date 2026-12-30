import { APPLE_FACES, appleFace, offerState, type Product } from './catalog.ts'
import { resolveDirectBuy } from '../../utils/directBuy.ts'

type QuickContext = { currency: string; authenticated: boolean; walletOnly: boolean; miniApp: boolean }

// This shortcut only opens checkout. The detail loader revalidates the SKU and
// removes the one-shot request before handing off to the usual order preview.
export function quickSelection(item: Product, context: QuickContext) {
  if (!appleFace(item) || item.fulfillment_type !== 'auto' || offerState(item, context.currency) !== 'ready') return null
  const { id, slug, purchase_type, skus } = item
  if (!Array.isArray(skus)) return null
  const active = skus.filter(sku => sku?.is_active === true)
  if (active.length !== 1 || active[0].price_amount == null) return null
  const choice = resolveDirectBuy({ buy: '1', qty: '1' }, { ...item, id, slug, purchase_type, skus }, { ...context, slug })
  return choice && 'skuId' in choice ? { buy: '1', sku: String(choice.skuId), qty: '1' } : null
}

export function shareArt(brand: string | undefined, slug: string, original: string) {
  if (brand !== 'MXS Store') return original
  if (!slug && (!original || original === '/uploads/store/unigift-192.png')) return '/mxs/store.png'
  const face = appleFace({ slug })
  if (face && (APPLE_FACES as readonly number[]).includes(face) && (!original || original === '/uploads/store/apple-gift-card.png')) {
    return '/mxs/us-' + face + '.png'
  }
  return original
}
