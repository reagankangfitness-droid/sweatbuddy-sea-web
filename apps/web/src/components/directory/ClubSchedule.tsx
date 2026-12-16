'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, ArrowUpRight, CalendarDays, ChevronRight } from 'lucide-react'
import type { ClubLink } from '@/lib/club-page'
import type { SavedClub, SavedEvent } from '@/lib/saved-directory'
import { discoveryDayLabel } from '@/lib/explore-directory'
import { hasHostedEventEnded } from '@/lib/hosted-event-time'
import { useClubSessionHref } from './ClubDirectoryBack'
import { ClubSession, sessionAvailability, sessionPrice } from './DiscoveryCard'
import { DetailSaveButton } from './CommunityDetailActions'

const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'Asia/Singapore' })

function SessionAction({
  event,
  club,
  href,
  children,
  label,
  className,
}: {
  event: SavedEvent
  club: SavedClub
  href: (slug: string) => string
  children: ReactNode
  label: string
  className: string
}) {
  if (event.hostedEventSlug)
    return (
      <Link
        href={href(event.hostedEventSlug)}
        prefetch={false}
        className={className}
        aria-label={label}
      >
        {children}
      </Link>
    )
  return (
    <ClubSession event={event} club={club}>
      <button type="button" className={className} aria-label={label}>
        {children}
      </button>
    </ClubSession>
  )
}

const primaryStyle =
  'inline-flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-[#F4EB7A] px-3 text-[14px] font-semibold tracking-[-0.02em] text-[#11120F] hover:bg-[#EBE063] sm:text-[15px]'

function OfficialAction({ link }: { link: ClubLink }) {
  if (link.href.startsWith('/h/'))
    return (
      <Link className={primaryStyle} href={link.href}>
        View host
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    )
  return (
    <a href={link.href} target="_blank" rel="noopener noreferrer" className={primaryStyle}>
      {link.label === 'Website' || link.label === 'Official page'
        ? 'Visit website'
        : 'Open ' + link.label}
      <ArrowUpRight className="size-[17px] shrink-0" aria-hidden />
    </a>
  )
}

export function ClubSchedule({
  club,
  events,
  official,
  usualSchedule,
  serverNowMs,
  gallery,
  singlePhoto,
  intro,
  firstVisit,
}: {
  club: SavedClub
  events: SavedEvent[]
  official?: ClubLink
  usualSchedule: string
  serverNowMs: number
  gallery: ReactNode
  singlePhoto: boolean
  intro: ReactNode
  firstVisit: ReactNode
}) {
  const router = useRouter()
  const [about, setAbout] = useState(false)
  const [now, setNow] = useState(serverNowMs)
  const href = useClubSessionHref(club.slug)
  const upcoming = events.filter(
    (e) => !hasHostedEventEnded({ startsAt: e.startsAtIso, endsAt: e.endsAtIso }, new Date(now)),
  )
  const first = upcoming[0]
  const actionLabel =
    first && Date.parse(first.startsAtIso) <= now ? 'View current session' : 'View next session'

  useEffect(() => {
    const tick = () => setNow(Date.now())
    const resume = () => {
      if (document.visibilityState !== 'visible') return
      tick()
      router.refresh()
    }
    tick()
    document.addEventListener('visibilitychange', resume)
    return () => {
      document.removeEventListener('visibilitychange', resume)
    }
  }, [router])

  // Advance the action and close any expired signup sheet at the session boundary.
  useEffect(() => {
    const boundaries = events.flatMap((event) => {
      const start = Date.parse(event.startsAtIso)
      return [start, event.endsAtIso ? Date.parse(event.endsAtIso) : start + 3600000]
    })
    const next = Math.min(now + 60000, ...boundaries.filter((boundary) => boundary > now))
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(10, next - Date.now()))
    return () => window.clearTimeout(timer)
  }, [events, now])

  const inset = 'mx-auto w-[90%] min-w-0 sm:w-full sm:max-w-[650px] lg:max-w-none'
  return (
    <div
      className={`grid grid-cols-1 items-start gap-x-[5%] ${singlePhoto ? 'lg:grid-cols-[1.08fr_1fr]' : 'lg:grid-cols-[minmax(0,1fr)_minmax(405px,42%)] lg:grid-rows-[auto_auto_1fr]'}`}
    >
      <div className={singlePhoto ? 'min-w-0 lg:self-center' : 'min-w-0 lg:col-span-2'}>
        {gallery}
      </div>
      <div
        className={`${inset} mt-5 sm:mt-7 ${singlePhoto ? 'lg:mt-0 lg:self-center' : 'lg:mt-9'}`}
      >
        {intro}
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-white px-[5%] pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 lg:static lg:mt-6 lg:border-none lg:bg-transparent lg:p-0">
          <div className="mx-auto flex max-w-[630px] items-center gap-2.5 lg:mx-0 lg:max-w-[365px]">
            {first ? (
              <SessionAction
                key={first.id}
                event={first}
                club={club}
                href={href}
                label={actionLabel}
                className={primaryStyle}
              >
                {actionLabel} <ArrowRight className="size-[17px] shrink-0" aria-hidden />
              </SessionAction>
            ) : official ? (
              <OfficialAction link={official} />
            ) : (
              <Link className={primaryStyle} href="/map?view=clubs">
                Find clubs <ArrowRight className="size-4" aria-hidden />
              </Link>
            )}
            <DetailSaveButton slug={club.slug} name={club.name} />
          </div>
        </div>
      </div>
      <nav
        aria-label="Club details"
        className={`${inset} mt-3 flex scroll-mt-3 items-center gap-6 border-b border-black/15 min-[360px]:gap-7 lg:hidden`}
      >
        {[
          { label: 'Sessions', details: false },
          { label: 'First visit', details: true },
        ].map(({ label, details }) => (
          <button
            key={label}
            type="button"
            onClick={(e) => {
              if (details === about) return
              const tabs = e.currentTarget.closest('nav')
              setAbout(details)
              if (tabs && tabs.getBoundingClientRect().top > window.innerHeight * 0.3) {
                tabs.scrollIntoView({
                  block: 'start',
                  behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                    ? 'instant'
                    : 'smooth',
                })
              }
            }}
            aria-pressed={about === details}
            className="-mb-px inline-flex min-h-[54px] items-center gap-1.5 border-b-[3px] border-transparent text-[16px] font-semibold tracking-[-0.025em] text-[#61635C] aria-pressed:border-[#10110F] aria-pressed:text-black"
          >
            {label}
            {!details && !!upcoming.length && (
              <span className="text-xs font-medium tabular-nums text-[#666861]">
                {upcoming.length}
              </span>
            )}
          </button>
        ))}
        {!about && !!first && (
          <span className="ml-auto text-[12px] font-medium text-[#686A63]">SGT</span>
        )}
      </nav>
      <section
        aria-label="Club schedule"
        className={`${inset} lg:mt-9 lg:rounded-[24px] lg:border lg:border-[#E3E1D8] lg:bg-white lg:px-6 lg:pb-1 lg:pt-5 ${singlePhoto ? 'lg:col-start-1 lg:row-start-2' : 'lg:col-start-2 lg:row-span-2 lg:row-start-2'}`}
      >
        <div className={about ? 'hidden lg:block' : ''}>
          <div className="hidden items-center justify-between gap-3 border-b border-black/10 pb-4 lg:flex">
            <h2 className="text-[25px] font-semibold leading-tight tracking-[-0.045em]">
              Sessions
            </h2>
            {!!first && <span className="text-[13px] text-[#60615C]">Singapore time</span>}
          </div>
          {first ? (
            <div className="divide-y divide-black/10">
              {upcoming.map((event, i) => {
                const date = new Date(event.startsAtIso)
                const when =
                  date.getTime() <= now ? 'Happening now' : discoveryDayLabel(event.date, now)
                const price = sessionPrice(event, club)
                const spots = sessionAvailability(event)
                return (
                  <SessionAction
                    key={event.id}
                    event={event}
                    club={club}
                    href={href}
                    label={[
                      event.title,
                      when,
                      event.timeLabel,
                      event.place,
                      price,
                      spots || 'Club signup',
                    ].join(', ')}
                    className="group flex w-full items-center gap-3 py-[18px] text-left sm:gap-4 lg:py-5"
                  >
                    <span
                      aria-hidden
                      className={`grid h-[59px] w-[50px] shrink-0 content-center justify-items-center self-start rounded-[14px] leading-none sm:w-[55px] ${i === 0 ? 'bg-[#F5F0C5]' : 'bg-[#EFEDE6]'}`}
                    >
                      <span className="text-[11px] font-semibold uppercase tracking-[0.055em]">
                        {month.format(date)}
                      </span>
                      <span className="mt-1 text-[23px] font-semibold leading-none tracking-[-0.05em]">
                        {Number(event.date.slice(-2))}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <span className="block text-[13px] font-medium tracking-[-0.015em] text-[#53554F]">
                        {when} · {event.timeLabel}
                      </span>
                      <span className="mt-1 block text-[19px] font-semibold leading-[1.14] tracking-[-0.04em] group-hover:underline group-hover:underline-offset-4 sm:text-xl">
                        {event.title}
                      </span>
                      <span className="mt-1 block text-[13px] leading-[1.45] text-[#5B5D57] sm:text-[14px]">
                        {event.place}
                      </span>
                      <span className="mt-2 flex flex-wrap items-center gap-x-2 text-[13px] font-medium tracking-[-0.015em]">
                        {price !== 'Check details' && (
                          <>
                            {price}
                            <span className="text-black/50">·</span>
                          </>
                        )}
                        <span
                          className={
                            event.isFull
                              ? 'text-[#8C481F]'
                              : spots
                                ? 'text-[#286247]'
                                : 'text-[#5B5D57]'
                          }
                        >
                          {spots || 'Club signup'}
                        </span>
                      </span>
                    </span>
                    <ChevronRight className="size-[18px] shrink-0 text-[#555750]" aria-hidden />
                  </SessionAction>
                )
              })}
            </div>
          ) : (
            <div className="flex gap-3.5 py-6">
              <CalendarDays className="mt-0.5 size-5 shrink-0" aria-hidden />
              <div>
                <h3 className="text-[19px] font-semibold leading-tight tracking-[-0.035em]">
                  No upcoming dates listed
                </h3>
                <p className="mt-2 text-[15px] leading-[1.5] text-[#54554D]">{usualSchedule}</p>
                {official && (
                  <p className="mt-2 text-sm text-[#54554D]">
                    Check with the club before heading out.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
      <section
        aria-label="First visit"
        className={`${inset} pt-6 lg:block ${singlePhoto ? 'lg:col-start-2 lg:row-start-2 lg:mt-9 lg:pt-4' : 'lg:col-start-1 lg:row-start-3 lg:mt-7 lg:border-t lg:border-black/10 lg:pt-7'} ${about ? '' : 'hidden'}`}
      >
        <h2 className="mb-5 hidden text-[27px] font-semibold leading-tight tracking-[-0.045em] lg:block">
          First visit
        </h2>
        {firstVisit}
      </section>
    </div>
  )
}
