'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bookmark, CalendarDays, Plus } from 'lucide-react'
import { useSavedCommunities } from '@/lib/saved-communities'

export function SiteHeader() {
  const pathname = usePathname()
  const { savedCount, hydrated } = useSavedCommunities()

  return (
    <header className="sticky top-0 z-40 border-b border-black/10 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="group flex items-center gap-2.5 focus-visible:outline-none">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0A0A0A] text-[13px] font-bold tracking-tight text-white transition-transform group-hover:scale-[1.03]">
            S.
          </span>
          <span className="text-[17px] font-semibold tracking-[-0.03em] text-[#0A0A0A]">
            sweatbuddies
          </span>
          <span className="hidden rounded-full border border-black/10 bg-[#F6F6F5] px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#525252] sm:inline-flex">
            SG
          </span>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Primary navigation">
          <Link
            href="/"
            className={`hidden rounded-full px-3 py-2 text-sm sm:px-3.5 font-medium transition-colors sm:inline-flex ${
              pathname === '/'
                ? 'bg-[#F6F6F5] text-[#0A0A0A]'
                : 'text-[#525252] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]'
            }`}
          >
            Directory
          </Link>

          <Link
            href="/this-week"
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm sm:px-3.5 font-medium transition-colors ${
              pathname === '/this-week'
                ? 'bg-[#0A0A0A] text-white'
                : 'text-[#525252] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]'
            }`}
          >
            <CalendarDays className="hidden h-4 w-4 sm:block" />
            <span className="whitespace-nowrap">This week</span>
          </Link>

          <Link
            href="/saved"
            aria-label="Saved communities"
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm sm:px-3.5 font-medium transition-colors ${
              pathname === '/saved'
                ? 'bg-[#0A0A0A] text-white'
                : 'text-[#525252] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]'
            }`}
          >
            <Bookmark className="h-4 w-4" />
            <span className="hidden sm:inline">Saved</span>
            {hydrated && savedCount > 0 && (
              <span
                className={`ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                  pathname === '/saved'
                    ? 'bg-white text-[#0A0A0A]'
                    : 'bg-[#0A0A0A] text-white'
                }`}
              >
                {savedCount}
              </span>
            )}
          </Link>

          <Link
            href="/submit"
            aria-label="Suggest a club"
            className={`hidden items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition-colors md:inline-flex ${
              pathname === '/submit'
                ? 'bg-[#F6F6F5] text-[#0A0A0A]'
                : 'text-[#525252] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]'
            }`}
          >
            <span>Suggest a club</span>
          </Link>

          <Link
            href="/host"
            aria-label="Host a session"
            className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors sm:h-10 sm:px-4 sm:text-sm ${
              pathname.startsWith('/host')
                ? 'bg-[#262626] text-white'
                : 'bg-[#0A0A0A] text-white hover:bg-[#262626]'
            }`}
          >
            <Plus className="h-4 w-4" />
            <span className="whitespace-nowrap sm:hidden">Host</span>
            <span className="hidden whitespace-nowrap sm:inline">Host a session</span>
          </Link>
        </nav>
      </div>
    </header>
  )
}
