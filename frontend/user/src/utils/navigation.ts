export const DEFAULT_INTERNAL_REDIRECT = '/me/orders'

/** Keep post-authentication navigation on this storefront origin. */
export const normalizeInternalRedirect = (value: unknown, fallback = DEFAULT_INTERNAL_REDIRECT): string => {
  const path = typeof value === 'string' ? value.trim() : ''
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\') || /[\u0000-\u001f\u007f]/.test(path)) {
    return fallback
  }
  return path
}
