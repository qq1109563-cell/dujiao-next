import type { PublicCategory } from '../../utils/category.ts'
import { appleFace, type Product } from './catalog.ts'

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
  const normalized = value.normalize('NFKC')
  // Product titles are in English even in the Chinese storefront. Only rewrite
  // full, unambiguous aliases, keeping free text and other regions intact.
  const alias = /(?:(?:美(?:[区區]|[国國](?:[区區])?)|US(?!D))\s*)?(?:(?:苹果|蘋果)\s*(?:[礼禮]品卡|卡)|apple\s*(?:gift\s*card|[礼禮]品卡|卡))(?:\s+(?:美(?:[区區]|[国國](?:[区區])?)|US(?!D)))?|美(?:[区區]|[国國](?:[区區])?)\s*(?:卡|[礼禮]品卡|apple\s*gift\s*card)(?:\s+US(?!D))?/i.exec(normalized)
  if (alias?.[0] === normalized) return 'Apple Gift Card'
  const amount = alias && (alias.index === 0 || normalized.endsWith(alias[0]))
    ? normalized.replace(alias[0], '').trim() : normalized
  const wholeDollar = '([1-9][0-9]{0,5}|[1-9][0-9]{0,2},[0-9]{3})(?:\\.00)?'
  const prefix = new RegExp(`^(?:USD|US\\s*\\$|\\$|US|美元|美金)\\s*${wholeDollar}$`, 'i')
  const suffix = new RegExp(`^${wholeDollar}\\s*(?:USD|US\\s*\\$|US|美元|美金)$`, 'i')
  const match = prefix.exec(amount) ?? suffix.exec(amount) ?? new RegExp(`^${wholeDollar}$`).exec(amount)
  return match?.[1]?.replace(',', '') ?? value
}

// A substring match for 50 also returns 500. Narrow only complete results,
// preserving other products and partial searches without an exact denomination.
export function matchingFaces(items: Product[], query: string, total: number) {
  if (items.length < 2 || total > items.length) return items
  const keyword = productKeyword(query)
  if (!/^[1-9][0-9]{0,5}$/.test(keyword)) return items
  const amount = Number(keyword)
  if (!items.some(item => appleFace(item) === amount)) return items
  return items.filter(item => {
    const face = appleFace(item)
    return face === null || face === amount
  })
}
