'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CalendarDays, Compass, Plus, Ticket } from 'lucide-react'

const HIDDEN_PREFIXES = ['/e/', '/door/', '/host/new', '/admin']

export function MobileBottomNav() {
  const pathname = usePathname()

  if (!pathname || HIDDEN_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix))) {
    return null
  }

  const isExplore = pathname === '/'
  const isThisWeek = pathname.startsWith('/this-week')
  const isPasses =
    pathname.startsWith('/me') ||
    pathname.startsWith('/host') ||
    pathname.startsWith('/saved')

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-white/95 backdrop-blur-xl md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto grid h-16 max-w-md grid-cols-4 items-center px-2">
        <Link
          href="/"
          className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium lowercase transition-colors ${
            isExplore ? 'text-[#000000]' : 'text-[#737373] active:text-[#000000]'
          }`}
        >
          <span className="relative flex h-6 w-6 items-center justify-center">
            <Compass className={`h-5 w-5 ${isExplore ? 'stroke-[2.3]' : 'stroke-[1.75]'}`} />
            {isExplore && (
              <span
                aria-hidden="true"
                className="absolute -top-1 right-0 h-1.5 w-1.5 rounded-full bg-[#000000]"
              />
            )}
          </span>
          <span className={isExplore ? 'font-semibold' : ''}>explore</span>
        </Link>

        <Link
          href="/this-week"
          className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium lowercase transition-colors ${
            isThisWeek ? 'text-[#000000]' : 'text-[#737373] active:text-[#000000]'
          }`}
        >
          <span className="relative flex h-6 w-6 items-center justify-center">
            <CalendarDays className={`h-5 w-5 ${isThisWeek ? 'stroke-[2.3]' : 'stroke-[1.75]'}`} />
            {isThisWeek && (
              <span
                aria-hidden="true"
                className="absolute -top-1 right-0 h-1.5 w-1.5 rounded-full bg-[#000000]"
              />
            )}
          </span>
          <span className={isThisWeek ? 'font-semibold' : ''}>this week</span>
        </Link>

        <Link
          href="/host/new"
          className="flex flex-col items-center justify-center gap-1 py-1 text-[11px] font-semibold lowercase text-[#000000]"
        >
          <span className="flex h-8 w-12 items-center justify-center rounded-full bg-[#F4EB7A] text-[#000000] shadow-[0_2px_10px_rgba(0,0,0,0.12)] transition-transform active:scale-95">
            <Plus className="h-4 w-4 stroke-[2.5]" />
          </span>
          <span>host</span>
        </Link>

        <Link
          href="/me"
          className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium lowercase transition-colors ${
            isPasses ? 'text-[#000000]' : 'text-[#737373] active:text-[#000000]'
          }`}
        >
          <span className="relative flex h-6 w-6 items-center justify-center">
            <Ticket className={`h-5 w-5 ${isPasses ? 'stroke-[2.3]' : 'stroke-[1.75]'}`} />
            {isPasses && (
              <span
                aria-hidden="true"
                className="absolute -top-1 right-0 h-1.5 w-1.5 rounded-full bg-[#000000]"
              />
            )}
          </span>
          <span className={isPasses ? 'font-semibold' : ''}>passes</span>
        </Link>
      </div>
    </nav>
  )
}
