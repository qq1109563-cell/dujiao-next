/** Return only URLs that are safe to place in an href attribute. */
export const safeLink = (value: unknown): string => {
  if (typeof value !== 'string') return ''
  const candidate = value.trim()
  if (!candidate || /[\\\u0000-\u0020]/.test(candidate) || /%0[ad]/i.test(candidate)) return ''
  if (/^\/(?!\/)/.test(candidate) || /^#/.test(candidate)) return candidate
  if (/^mailto:[^@:?]+@[^@:?]+$/i.test(candidate) || /^tel:\+?[0-9-]+$/i.test(candidate)) return candidate
  if (!/^https?:\/\//i.test(candidate)) return ''
  try {
    const url = new URL(candidate)
    return !url.username && !url.password && url.hostname ? url.href : ''
  } catch {
    return ''
  }
}

/** Banner links marked external must remain absolute HTTP(S) URLs. */
export const safeHttpLink = (value: unknown): string => {
  const link = safeLink(value)
  return /^https?:\/\//i.test(link) ? link : ''
}
