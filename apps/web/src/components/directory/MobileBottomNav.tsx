'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CalendarDays, Map, Plus, Ticket } from 'lucide-react'

const HIDDEN_PREFIXES = ['/e/', '/door/', '/host/new', '/admin']

export function MobileBottomNav() {
  const pathname = usePathname()

  if (
    !pathname ||
    HIDDEN_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix))
  ) {
    return null
  }

  const isExplore = pathname === '/'
  const isThisWeek = pathname.startsWith('/this-week')
  const isPasses =
    pathname.startsWith('/me') ||
    pathname.startsWith('/host') ||
    pathname.startsWith('/saved')

  return (
    <div
      className="pointer-events-none fixed inset-x-4 z-40 flex justify-center md:hidden"
      style={{ bottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <nav
        aria-label="Mobile navigation"
        className="pointer-events-auto grid w-full max-w-[356px] grid-cols-4 items-center gap-1 rounded-full border border-white/15 bg-[#0A0A0A]/95 p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.48)] backdrop-blur-xl"
      >
        <Link
          href="/"
          className={`flex flex-col items-center justify-center gap-0.5 rounded-full py-2 text-[10px] font-medium lowercase transition-colors ${
            isExplore ? 'bg-white/15 text-[#F4EB7A]' : 'text-white/70 active:text-white'
          }`}
        >
          <Map className={`h-4 w-4 ${isExplore ? 'stroke-[2.3]' : 'stroke-[1.8]'}`} />
          <span className={isExplore ? 'font-semibold' : ''}>map</span>
        </Link>

        <Link
          href="/this-week"
          className={`flex flex-col items-center justify-center gap-0.5 rounded-full py-2 text-[10px] font-medium lowercase transition-colors ${
            isThisWeek ? 'bg-white/15 text-[#F4EB7A]' : 'text-white/70 active:text-white'
          }`}
        >
          <CalendarDays className={`h-4 w-4 ${isThisWeek ? 'stroke-[2.3]' : 'stroke-[1.8]'}`} />
          <span className={isThisWeek ? 'font-semibold' : ''}>week</span>
        </Link>

        <Link
          href="/host/new"
          className="flex flex-col items-center justify-center gap-0.5 rounded-full bg-[#F4EB7A] py-2 text-[10px] font-bold lowercase text-[#000000] shadow-[0_2px_12px_rgba(244,235,122,0.28)] transition-transform active:scale-95"
        >
          <Plus className="h-4 w-4 stroke-[2.6]" />
          <span>host</span>
        </Link>

        <Link
          href="/me"
          className={`flex flex-col items-center justify-center gap-0.5 rounded-full py-2 text-[10px] font-medium lowercase transition-colors ${
            isPasses ? 'bg-white/15 text-[#F4EB7A]' : 'text-white/70 active:text-white'
          }`}
        >
          <Ticket className={`h-4 w-4 ${isPasses ? 'stroke-[2.3]' : 'stroke-[1.8]'}`} />
          <span className={isPasses ? 'font-semibold' : ''}>passes</span>
        </Link>
      </nav>
    </div>
  )
}
