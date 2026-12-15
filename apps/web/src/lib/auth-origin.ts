/** The trusted origin used by authentication emails. Never read forwarding headers. */
export function getAuthOrigin(requestUrl: string): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim()
  if (configured) {
    const url = new URL(configured)
    if (
      url.username ||
      url.password ||
      (url.protocol !== 'https:' &&
        !(process.env.NODE_ENV !== 'production' && url.protocol === 'http:'))
    ) {
      throw new Error('NEXT_PUBLIC_APP_URL must be a trusted HTTPS origin.')
    }
    return url.origin
  }
  if (process.env.NODE_ENV !== 'production') {
    const url = new URL(requestUrl)
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]') {
      return url.origin
    }
  }
  return 'https://www.sweatbuddies.co'
}
