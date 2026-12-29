/**
 * Keep post-auth navigation inside the current storefront. Values originate
 * in a query string or session storage and must never become an external URL.
 */
export const normalizeAuthReturnPath = (value: unknown, fallback = '/me/orders'): string => {
  const path = typeof value === 'string' ? value.trim() : ''
  const pathname = path.split(/[?#]/, 1)[0] || ''
  if (path === '' || !path.startsWith('/') || path.startsWith('//') || pathname.includes('\\') || /%(?:2f|5c)/i.test(pathname)) {
    return fallback
  }
  // Reject encoded/control separators that can be interpreted differently by
  // a browser or router after navigation.
  if (/[\u0000-\u001f\u007f]/.test(path)) return fallback
  return path
}
