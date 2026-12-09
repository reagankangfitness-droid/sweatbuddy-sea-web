'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bookmark, CalendarDays, Plus } from 'lucide-react'
import { useSavedCommunities } from '@/lib/saved-communities'

export function SiteHeader() {
  const pathname = usePathname()
  const { savedCount, hydrated } = useSavedCommunities()

  return (
    <header className="sticky top-0 z-40 border-b-2 border-[#0A0A0A] bg-white">
      {/* 2001 Sport-Tech Telemetry Strip */}
      <div className="border-b border-[#0A0A0A] bg-[#0A0A0A] text-[#F6F5F0]">
        <div className="mx-auto flex h-7 max-w-[1440px] items-center justify-between gap-4 px-4 font-mono text-[10px] font-medium uppercase tracking-[0.12em] sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 truncate">
            <span className="inline-block h-1.5 w-1.5 shrink-0 bg-[#CCFF00]" aria-hidden="true" />
            <span className="truncate">
              SG // 1.3521°N 103.8198°E // INDEPENDENT &amp; OUTDOOR FITNESS INDEX
            </span>
          </div>
          <span className="hidden shrink-0 text-[#CCFF00] md:inline">
            SGT UTC+8 // ZERO CLASSPASS
          </span>
        </div>
      </div>

      {/* Main Navigation Row */}
      <div className="mx-auto flex h-[60px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="group flex items-center gap-2.5 focus-visible:outline-none">
          <span className="flex h-8 w-8 items-center justify-center rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-[#CCFF00] font-mono text-[13px] font-bold tracking-tight text-[#0A0A0A] shadow-[2px_2px_0_#0A0A0A] transition-transform group-hover:-translate-x-[1px] group-hover:-translate-y-[1px]">
            SB
          </span>
          <span className="text-[16px] font-bold uppercase tracking-[-0.03em] text-[#0A0A0A] sm:text-[17px]">
            sweatbuddies
          </span>
          <span className="hidden rounded-[2px] border border-[#0A0A0A] bg-[#F6F5F0] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0A0A0A] sm:inline-flex">
            [SG]
          </span>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Primary navigation">
          <Link
            href="/"
            className={`hidden h-9 items-center rounded-[2px] border-[1.5px] px-3 font-mono text-xs font-bold uppercase tracking-wider transition-all sm:inline-flex ${
              pathname === '/'
                ? 'border-[#0A0A0A] bg-[#0038FF] text-white shadow-[2px_2px_0_#0A0A0A]'
                : 'border-transparent text-[#0A0A0A] hover:border-[#0A0A0A] hover:bg-[#E6ECFF] hover:text-[#0038FF]'
            }`}
          >
            Directory
          </Link>

          <Link
            href="/this-week"
            className={`inline-flex h-9 items-center gap-1.5 rounded-[2px] border-[1.5px] px-2.5 font-mono text-[11px] font-bold uppercase tracking-wider transition-all sm:px-3 sm:text-xs ${
              pathname === '/this-week'
                ? 'border-[#0A0A0A] bg-[#0038FF] text-white shadow-[2px_2px_0_#0A0A0A]'
                : 'border-transparent text-[#0A0A0A] hover:border-[#0A0A0A] hover:bg-[#E6ECFF] hover:text-[#0038FF]'
            }`}
          >
            <CalendarDays className="hidden h-3.5 w-3.5 sm:block" />
            <span className="whitespace-nowrap">This week</span>
          </Link>

          <Link
            href="/saved"
            aria-label="Saved communities"
            className={`inline-flex h-9 items-center gap-1.5 rounded-[2px] border-[1.5px] px-2.5 font-mono text-xs font-bold uppercase tracking-wider transition-all sm:px-3 ${
              pathname === '/saved'
                ? 'border-[#0A0A0A] bg-[#0038FF] text-white shadow-[2px_2px_0_#0A0A0A]'
                : 'border-transparent text-[#0A0A0A] hover:border-[#0A0A0A] hover:bg-[#E6ECFF] hover:text-[#0038FF]'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Saved</span>
            {hydrated && savedCount > 0 && (
              <span
                className={`inline-flex min-w-5 items-center justify-center rounded-[2px] border border-[#0A0A0A] px-1 py-0.5 font-mono text-[10px] font-bold leading-none ${
                  pathname === '/saved'
                    ? 'bg-[#CCFF00] text-[#0A0A0A]'
                    : 'bg-[#0038FF] text-white'
                }`}
              >
                {savedCount}
              </span>
            )}
          </Link>

          <Link
            href="/host"
            aria-label="Host a session"
            className={`zine-btn inline-flex h-9 items-center gap-1.5 px-3 font-mono text-[11px] font-bold uppercase tracking-wider sm:px-3.5 sm:text-xs ${
              pathname.startsWith('/host')
                ? 'bg-[#0038FF] text-white'
                : 'bg-[#CCFF00] text-[#0A0A0A] hover:bg-[#0038FF] hover:text-white'
            }`}
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            <span className="whitespace-nowrap sm:hidden">Host</span>
            <span className="hidden whitespace-nowrap sm:inline">Host a session</span>
          </Link>
        </nav>
      </div>
    </header>
  )
}
