import type { PublicCategory } from '../../utils/category.ts'
import type { Product } from './catalog.ts'

// A first page alone cannot tell us whether a category has any products.
export function storefrontCategories(categories: PublicCategory[], products: Product[], total: number) {
  const seen = new Set<string>()
  const occupied = new Set(products.map(product => Number(product.category_id || product.category?.id)))
  const parents = new Set(categories.filter(c => occupied.has(c.id)).map(c => c.parent_id))
  return categories.filter(c => {
    if (!c.slug?.trim() || seen.has(c.slug) || c.slug.includes('/') || c.slug === '..' || c.slug === '.') return false
    if (total <= products.length && !occupied.has(c.id) && !parents.has(c.id)) return false
    seen.add(c.slug)
    return true
  })
}

export function adjacentFace(items: Product[], slug: string, direction: -1 | 1) {
  const at = items.findIndex(p => p.slug === slug)
  if (at < 0 || items.length < 2) return undefined
  return items[(at + direction + items.length) % items.length]
}

export function swipeDirection(x: number, y: number) {
  if (Math.abs(x) < 36 || Math.abs(x) < Math.abs(y) * 1.6) return 0
  return x < 0 ? 1 : -1
}

export function productKeyword(text: string) {
  const value = text.trim()
  const face = /^(?:US\s*)?\$\s*([1-9][0-9]{0,5})$/i.exec(value)
  return face?.[1] ?? value
}
