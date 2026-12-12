'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowRight, Bookmark, CalendarDays } from 'lucide-react'
import { useSavedCommunities } from '@/lib/saved-communities'
import { HeaderAccountMenu } from '@/components/account/HeaderAccountMenu'

interface SiteHeaderProps {
  variant?: 'default' | 'overlay'
}

export function SiteHeader({ variant = 'default' }: SiteHeaderProps) {
  const pathname = usePathname()
  const { savedCount, hydrated } = useSavedCommunities()
  const isOverlay = variant === 'overlay'
  const hasMobileBottomNav = Boolean(
    pathname &&
      !['/e/', '/door/', '/host/new', '/admin'].some(
        (prefix) => pathname === prefix || pathname.startsWith(prefix),
      ),
  )

  return (
    <header
      className={
        isOverlay
          ? 'relative z-40 w-full bg-transparent'
          : 'sticky top-0 z-40 border-b border-[#0A0A0A]/10 bg-[#FAF9F5]/95 backdrop-blur-md'
      }
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6 lg:px-8">
        {/* Stacked Editorial Clubhouse Wordmark */}
        <Link
          href="/"
          className="group flex shrink-0 items-center gap-2 focus-visible:outline-none"
        >
          <span
            className={`flex flex-col text-[13px] font-semibold leading-[0.94] tracking-[-0.04em] transition-opacity group-hover:opacity-80 sm:text-[14px] ${
              isOverlay ? 'text-white' : 'text-[#0A0A0A]'
            }`}
          >
            <span>sweat</span>
            <span className={isOverlay ? 'text-[#F4EB7A]' : 'text-[#525252]'}>buddies</span>
          </span>
        </Link>

        <nav className="flex shrink-0 items-center gap-1 sm:gap-2" aria-label="Primary navigation">
          <Link
            href="/"
            className={`hidden rounded-full px-3 py-1.5 text-xs font-medium lowercase transition-colors md:inline-flex ${
              isOverlay
                ? 'text-white/85 hover:text-[#F4EB7A]'
                : pathname === '/'
                  ? 'text-[#0A0A0A] underline underline-offset-4'
                  : 'text-[#525252] hover:text-[#0A0A0A]'
            }`}
          >
            live map
          </Link>

          <Link
            href="/this-week"
            aria-label="This week schedule"
            className={`${hasMobileBottomNav ? 'hidden md:inline-flex' : 'inline-flex'} h-9 w-9 items-center justify-center rounded-full text-xs font-medium lowercase transition-colors sm:h-auto sm:w-auto sm:gap-1.5 sm:px-3 sm:py-1.5 ${
              isOverlay
                ? 'text-white/85 hover:text-[#F4EB7A]'
                : pathname === '/this-week'
                  ? 'bg-[#0A0A0A] text-[#F4EB7A]'
                  : 'text-[#525252] hover:text-[#0A0A0A]'
            }`}
          >
            <CalendarDays className="h-4 w-4 sm:hidden" />
            <span className="hidden whitespace-nowrap sm:inline">this week</span>
          </Link>

          <Link
            href="/saved"
            aria-label="Saved communities"
            className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full text-xs font-medium lowercase transition-colors sm:h-auto sm:w-auto sm:gap-1.5 sm:px-3 sm:py-1.5 ${
              isOverlay
                ? 'text-white/85 hover:text-[#F4EB7A]'
                : pathname === '/saved'
                  ? 'bg-[#0A0A0A] text-[#F4EB7A]'
                  : 'text-[#525252] hover:text-[#0A0A0A]'
            }`}
          >
            <Bookmark className="h-4 w-4 sm:hidden" />
            <span className="hidden sm:inline">saved</span>
            {hydrated && savedCount > 0 && (
              <span
                className={`absolute -right-0.5 -top-0.5 inline-flex min-w-4 items-center justify-center rounded-full px-1 py-0.5 font-mono text-[10px] font-semibold sm:static sm:ml-0.5 sm:min-w-5 sm:px-1.5 sm:text-[10px] ${
                  isOverlay
                    ? 'bg-[#F4EB7A] text-[#0A0A0A]'
                    : pathname === '/saved'
                      ? 'bg-[#F4EB7A] text-[#0A0A0A]'
                      : 'bg-[#0A0A0A] text-[#F4EB7A]'
                }`}
              >
                {savedCount}
              </span>
            )}
          </Link>

          {/* Signature Butter Yellow Pill CTA (hidden when already on /host/new or on mobile routes with bottom nav) */}
          {pathname !== '/host/new' && (
            <Link
              href="/host/new"
              aria-label="Host a session"
              className={`${hasMobileBottomNav ? 'hidden md:inline-flex' : 'inline-flex'} h-9 items-center gap-1 rounded-full bg-[#F4EB7A] px-3 text-xs font-semibold lowercase text-[#0A0A0A] shadow-[0_2px_10px_rgba(10,10,10,0.12)] transition-colors hover:bg-[#EBE063] sm:h-9 sm:gap-1.5 sm:px-4`}
            >
              <span className="whitespace-nowrap sm:hidden">host</span>
              <span className="hidden whitespace-nowrap sm:inline">host</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}

          <HeaderAccountMenu variant={isOverlay ? 'dark' : 'light'} />
        </nav>
      </div>
    </header>
  )
}
