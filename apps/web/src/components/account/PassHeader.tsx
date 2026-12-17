import Link from 'next/link'
import {
  ArrowLeft,
  BookOpen,
  Bookmark,
  CalendarDays,
  ChevronDown,
  CircleUserRound,
  Plus,
  Ticket,
} from 'lucide-react'
import { HostSignOutButton } from '@/components/host/HostSignOutButton'
import { WorkspaceMenu } from '@/components/host/WorkspaceMenu'

type Account = { name: string | null; email: string; clubName: string | null }

export function PassHeader({
  account,
  passportBack,
}: {
  account?: Account | null
  passportBack?: 'attended' | 'hosted'
}) {
  const back =
    passportBack === 'attended'
      ? { href: '/me?view=history', label: 'Passes' }
      : passportBack === 'hosted'
        ? { href: '/host?view=past', label: 'Sessions' }
        : { href: '/map', label: 'Explore' }
  const name = account?.name || account?.clubName || account?.email.split('@')[0] || ''
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
  return (
    <header className="relative z-30 bg-[#10110F] pt-[env(safe-area-inset-top)] text-white">
      <nav
        aria-label="Account navigation"
        className="mx-auto grid min-h-[60px] max-w-[1440px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center px-[5%] text-[13px] font-medium sm:min-h-[72px] sm:px-[4.4%] sm:text-sm"
      >
        <Link
          href={back.href}
          className="inline-flex min-h-11 items-center gap-1.5 justify-self-start hover:underline"
        >
          <ArrowLeft className="size-4 shrink-0" aria-hidden />
          {back.label}
        </Link>
        <Link
          href="/"
          aria-label="SweatBuddies home"
          className="inline-flex min-h-11 items-center text-[clamp(18px,5.65vw,22px)] font-semibold leading-none tracking-[-0.06em] sm:text-[28px]"
        >
          sweat<span className="font-normal italic text-[#F4EB7A]">buddies</span>
        </Link>
        {account ? (
          <div className="min-w-0 justify-self-end">
            <WorkspaceMenu
              label="My account"
              trigger={
                <>
                  <span className="grid size-[33px] place-items-center rounded-full bg-[#F4EB7A] text-[12px] font-semibold text-black">
                    {initials || 'SB'}
                  </span>
                  <span className="hidden max-w-[162px] truncate md:inline">{name}</span>
                  <ChevronDown className="size-3.5" aria-hidden />
                </>
              }
            >
              <div className="mb-1 border-b border-black/10 px-3 py-2.5">
                <p className="break-words font-semibold">{name}</p>
                <p className="mt-0.5 break-all text-xs font-normal text-[#5D5F58]">
                  {account.email}
                </p>
              </div>
              <Link href="/me">
                <Ticket className="size-4" aria-hidden />
                My passes
              </Link>
              <Link href="/me/passport" prefetch={false}>
                <BookOpen className="size-4" aria-hidden />
                IRL Passport
              </Link>
              <Link href="/saved">
                <Bookmark className="size-4" aria-hidden />
                Saved clubs
              </Link>
              <Link href="/host">
                <CalendarDays className="size-4" aria-hidden />
                Manage sessions
              </Link>
              <Link href="/host/new">
                <Plus className="size-4" aria-hidden />
                Host a session
              </Link>
              <Link href="/me?tab=profile">
                <CircleUserRound className="size-4" aria-hidden />
                Edit profile
              </Link>
              <HostSignOutButton returnTo="/me" />
            </WorkspaceMenu>
          </div>
        ) : (
          <Link
            href="/saved"
            aria-label="Saved clubs"
            className="inline-flex min-h-11 min-w-11 items-center justify-end gap-2 justify-self-end hover:underline"
          >
            <Bookmark className="size-[18px]" aria-hidden />
            <span className="hidden sm:inline">Saved clubs</span>
          </Link>
        )}
      </nav>
    </header>
  )
}
