import { amountToCents } from './money.ts'

// Match the public preview emitted by internal/web. Query strings and fragments
// can contain transient or private values and never belong in share metadata.
function publicUrl(raw: string) {
  if (!/^https?:\/\/[^/]/i.test(raw) || /[\\\x00-\x1f\x7f]/.test(raw)) return ''
  try {
    const url = new URL(raw)
    if (url.username || url.password) return ''
    url.search = url.hash = ''
    return url.href
  } catch {
    return ''
  }
}

export function publicBase(configured: string, origin: string) {
  return (publicUrl(configured.trim()) || publicUrl(origin)).replace(/\/+$/, '')
}

export function productCanonical(base: string, slug: string) {
  if (!base || !slug || slug === '.' || slug === '..' || /[/\\\x00-\x1f\x7f]/.test(slug)) return ''
  return base + '/products/' + encodeURIComponent(slug)
}

export function publicImage(path: string, base: string, api = '') {
  const raw = path.trim().split(/[?#]/, 1)[0] || ''
  if (!raw || raw.startsWith('//')) return ''
  if (raw.includes(':')) return publicUrl(raw)
  // Bundled share cards live next to the storefront even with a separate API.
  const src = raw.startsWith('/') ? raw : '/' + raw
  const prefix = src.startsWith('/mxs/') ? '' : api.trim().replace(/\/+$/, '')
  if (prefix.startsWith('//')) return ''
  if (prefix && !prefix.startsWith('/')) return publicUrl(prefix + src)
  return publicUrl(base + prefix + src)
}

export function socialImageTags(image: string, title?: string) {
  const tags: Array<{ name?: string; property?: string; content: string }> = []
  tags.push({ name: 'twitter:card', content: image ? 'summary_large_image' : 'summary' })
  if (!image) return tags
  tags.push({ property: 'og:image', content: image }, { name: 'twitter:image', content: image })
  if (title) tags.push({ property: 'og:image:alt', content: title }, { name: 'twitter:image:alt', content: title })
  return tags
}

export function productOffer(price: unknown, currency: string, hidden: boolean, available: boolean) {
  const cents = amountToCents(price)
  if (hidden || cents === null || cents < 0) return undefined
  return {
    '@type': 'Offer',
    price,
    priceCurrency: currency,
    availability: available ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
  }
}
