'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bookmark, CalendarDays, Plus } from 'lucide-react'
import { useSavedCommunities } from '@/lib/saved-communities'
import { HeaderAccountMenu } from '@/components/account/HeaderAccountMenu'

export function SiteHeader() {
  const pathname = usePathname()
  const { savedCount, hydrated } = useSavedCommunities()

  return (
    <header className="sticky top-0 z-40 border-b border-[#0A0A0A]/10 bg-[#FAF9F6]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex min-w-0 shrink-0 items-center gap-2 focus-visible:outline-none sm:gap-2.5"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0A0A0A] text-[13px] font-bold tracking-tight text-white transition-transform group-hover:scale-[1.03]">
            S.
          </span>
          <span className="truncate text-[15px] font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-[17px]">
            sweatbuddies
          </span>
          <span className="hidden rounded-full border border-black/10 bg-[#F6F6F5] px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#525252] sm:inline-flex">
            SG
          </span>
        </Link>

        <nav className="flex shrink-0 items-center gap-1 sm:gap-2" aria-label="Primary navigation">
          <Link
            href="/"
            className={`hidden rounded-full px-3 py-2 text-sm font-medium transition-colors sm:px-3.5 md:inline-flex ${
              pathname === '/'
                ? 'bg-[#F6F6F5] text-[#0A0A0A]'
                : 'text-[#525252] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]'
            }`}
          >
            Live Map
          </Link>

          <Link
            href="/this-week"
            aria-label="This week schedule"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full text-sm font-medium transition-colors sm:h-auto sm:w-auto sm:gap-1.5 sm:px-3.5 sm:py-2 ${
              pathname === '/this-week'
                ? 'bg-[#0A0A0A] text-white'
                : 'text-[#525252] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]'
            }`}
          >
            <CalendarDays className="h-4 w-4" />
            <span className="hidden whitespace-nowrap sm:inline">This week</span>
          </Link>

          <Link
            href="/saved"
            aria-label="Saved communities"
            className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full text-sm font-medium transition-colors sm:h-auto sm:w-auto sm:gap-1.5 sm:px-3.5 sm:py-2 ${
              pathname === '/saved'
                ? 'bg-[#0A0A0A] text-white'
                : 'text-[#525252] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]'
            }`}
          >
            <Bookmark className="h-4 w-4" />
            <span className="hidden sm:inline">Saved</span>
            {hydrated && savedCount > 0 && (
              <span
                className={`absolute -right-0.5 -top-0.5 inline-flex min-w-4 items-center justify-center rounded-full px-1 py-0.5 font-mono text-[10px] font-semibold sm:static sm:ml-0.5 sm:min-w-5 sm:px-1.5 sm:text-[11px] ${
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
            href="/host/new"
            aria-label="Host a session"
            className={`inline-flex h-9 items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition-colors sm:h-10 sm:gap-1.5 sm:px-4 sm:text-sm ${
              pathname === '/host/new'
                ? 'bg-[#262626] text-white'
                : 'bg-[#0A0A0A] text-white hover:bg-[#262626]'
            }`}
          >
            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="whitespace-nowrap sm:hidden">Host</span>
            <span className="hidden whitespace-nowrap sm:inline">Host a session</span>
          </Link>

          <HeaderAccountMenu />
        </nav>
      </div>
    </header>
  )
}
