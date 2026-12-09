import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const LEGACY_DIRECTORY_REDIRECTS: Record<string, string> = {
  '/explore': '/',
  '/browse': '/',
  '/discover': '/',
  '/communities': '/',
  '/community': '/',
  '/singapore': '/',
  '/cities': '/',
  '/bangkok': '/',
  '/events': '/',
  '/this-week': '/',
  '/buddy': '/',
  '/crews': '/',
  '/new-to-singapore': '/',
  '/communities/saved': '/saved',
  '/me': '/saved',
  '/my-bookings': '/saved',
  '/my-sessions': '/saved',
  '/communities/nominate': '/submit',
  '/communities/create': '/submit',
  '/for-organizers': '/submit',
  '/host': '/submit',
}

export default function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl

  const directTarget = LEGACY_DIRECTORY_REDIRECTS[pathname]
  if (directTarget) {
    const target = new URL(directTarget, request.url)
    if (directTarget === '/') {
      const q = searchParams.get('q')
      const category = searchParams.get('category') || searchParams.get('type') || searchParams.get('cat')
      const region = searchParams.get('region')
      const fit = searchParams.get('fit')
      const price = searchParams.get('price')
      if (q) target.searchParams.set('q', q)
      if (category) target.searchParams.set('category', category)
      if (region) target.searchParams.set('region', region)
      if (fit) target.searchParams.set('fit', fit)
      if (price) target.searchParams.set('price', price)
    }
    return NextResponse.redirect(target, 308)
  }

  if (pathname.startsWith('/singapore/')) {
    const category = pathname.replace('/singapore/', '').split('/')[0]
    const target = new URL('/', request.url)
    if (category) target.searchParams.set('category', category)
    return NextResponse.redirect(target, 308)
  }

  if (pathname.startsWith('/cities/')) {
    return NextResponse.redirect(new URL('/', request.url), 308)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next|api|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
  ],
}
