import Link from 'next/link'
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  CircleUserRound,
  Globe,
  Ticket,
  UsersRound,
} from 'lucide-react'
import { HostSignOutButton } from './HostSignOutButton'
import { WorkspaceMenu } from './WorkspaceMenu'

interface Props {
  host?: {
    name: string | null
    clubName: string | null
    handle?: string | null
    email: string
  } | null
  roster?: boolean
  pastSessions?: boolean
  backToClub?: string
}

export function HostWorkspaceHeader({ host, roster = false, pastSessions, backToClub }: Props) {
  const display = host?.clubName || host?.name || host?.email || ''
  const initials = display
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
  return (
    <header className="bg-[#0A0A0A] pt-[env(safe-area-inset-top)] text-white">
      <nav
        aria-label="Host navigation"
        className="mx-auto grid min-h-14 w-full max-w-[1440px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center px-[5%] sm:min-h-[68px] sm:px-[4.4%]"
      >
        <Link
          href={
            backToClub
              ? '/communities/' + encodeURIComponent(backToClub)
              : pastSessions
                ? '/host?view=past'
                : roster
                  ? '/host'
                  : '/'
          }
          className="inline-flex min-h-11 items-center gap-1.5 justify-self-start text-[13px] font-medium hover:underline sm:text-sm"
        >
          <ArrowLeft className="size-4 shrink-0" aria-hidden />
          {backToClub ? 'Club' : roster || pastSessions ? 'Sessions' : 'Home'}
        </Link>
        <Link
          href="/"
          aria-label="SweatBuddies home"
          className="inline-flex min-h-11 items-center max-[350px]:text-[18px] text-[21px] font-semibold leading-none tracking-[-0.06em] sm:text-[27px]"
        >
          sweat<span className="font-normal italic text-[#F4EB7A]">buddies</span>
        </Link>
        {host && (
          <div className="min-w-0 justify-self-end">
            <WorkspaceMenu
              label="Host account"
              trigger={
                <>
                  <span className="inline-flex size-8 items-center justify-center rounded-full bg-[#F4EB7A] text-xs font-semibold text-black">
                    {initials}
                  </span>
                  <span className="hidden max-w-[155px] truncate md:inline">{display}</span>
                  <ChevronDown className="size-3.5" aria-hidden />
                </>
              }
            >
              <div className="mb-1 border-b border-black/10 px-3 py-2.5">
                <p className="break-words font-semibold">{display}</p>
                {host.email !== display && (
                  <p className="mt-0.5 break-all text-xs font-normal text-[#5D5F58]">
                    {host.email}
                  </p>
                )}
              </div>
              {host.handle && (
                <Link href={`/h/${host.handle}`}>
                  <Globe className="size-4" aria-hidden />
                  View public profile
                </Link>
              )}
              <Link href="/host/setup">
                <UsersRound className="size-4" aria-hidden />
                Organiser setup
              </Link>
              <Link href="/me?tab=profile">
                <CircleUserRound className="size-4" aria-hidden />
                Edit profile
              </Link>
              <Link href="/me/passport?view=hosted" prefetch={false}>
                <BookOpen className="size-4" aria-hidden />
                IRL Passport
              </Link>
              <Link href="/me">
                <Ticket className="size-4" aria-hidden />
                My passes
              </Link>
              <HostSignOutButton />
            </WorkspaceMenu>
          </div>
        )}
      </nav>
    </header>
  )
}
