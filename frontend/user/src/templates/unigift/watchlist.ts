import { appleFace, offerState, type Product } from './catalog.ts'

export const WATCH_STORAGE = 'unigift-stock-watches'
export const WATCH_INTERVAL = 180_000
export function readWatches(raw: string | null): string[] {
  if (!raw) return []
  try {
    const list = JSON.parse(raw)
    if (!Array.isArray(list)) return []
    return [...new Set<string>(list.filter(slug => typeof slug === 'string' && appleFace({ slug })))].slice(0, 100)
  } catch { return [] }
}

export function findRestocked(items: Product[], watches: string[], currency: string) {
  return items.filter(item => watches.includes(item.slug) && offerState(item, currency) === 'ready')
}

// A stock check returns the entire Apple family. Keep the current search, page,
// sort order and unrelated products, and never substitute a re-created listing.
export function refreshWatched(items: Product[], latest: Product[], watches: string[]) {
  const updates = new Map(latest.filter(item => watches.includes(item.slug)).map(item => [item.slug, item]))
  return items.map(item => {
    const update = updates.get(item.slug)
    return update && update.id === item.id ? update : item
  })
}
