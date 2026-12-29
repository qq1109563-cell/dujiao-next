import { appleFace, isAppleGiftCardSlug, offerState, type Product } from './catalog.ts'

// Only reorder the US Apple positions on this server page. Keep other items in
// their merchant-defined positions, including any featured non-card products.
export function catalogPage(items: Product[], currency: string, inStock: boolean) {
  const visible = items
    .filter(item => !isAppleGiftCardSlug(item.slug) || appleFace(item) !== null)
    .filter(item => !inStock || offerState(item, currency) === 'ready')
  const cards = visible.filter(item => appleFace(item) !== null)
  if (cards.length < 2) return visible
  cards.sort((a, b) => appleFace(a)! - appleFace(b)!)
  let i = 0
  return visible.map(item => appleFace(item) === null ? item : cards[i++]!)
}
