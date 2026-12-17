'use client'

import Link from 'next/link'
import { PassportLink } from '@/components/passport/PassportLink'
import { useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  MapPin,
  Plus,
  ScanLine,
  Search,
  Clock3,
  CheckCircle2,
  X,
} from 'lucide-react'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import { SessionMenu } from './WorkspaceMenu'
import type { HostSessionSummary, HostSessionView } from '@/lib/host-session-summary'
import { isPosterCover } from '@/lib/poster-studio'

const views = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'past', label: 'Past' },
  { key: 'cancelled', label: 'Cancelled' },
] as const

function BookingSummary({ session: s }: { session: HostSessionSummary }) {
  const upcoming = [
    `${s.confirmed}${s.capacity === null ? '' : ' / ' + s.capacity} booked`,
    s.checkedIn > 0 && `${s.checkedIn} checked in`,
    s.waiting > 0 && `${s.waiting} waiting`,
    s.held > 0 && `${s.held} held`,
  ]
  const attendance = s.confirmed
    ? `${s.checkedIn} of ${s.confirmed} checked in`
    : 'No confirmed bookings'
  return (
    <p className="mt-1.5 text-balance text-[13px] leading-snug text-[#555650]">
      {s.view === 'cancelled'
        ? 'Cancelled'
        : s.view === 'past'
          ? attendance
          : upcoming.filter(Boolean).join(' · ')}
    </p>
  )
}

function FeaturedSession({ session: s }: { session: HostSessionSummary }) {
  const href = `/host/events/${s.id}`
  const ratio = s.capacity ? Math.min(100, (100 * s.confirmed) / s.capacity) : 0
  return (
    <article
      aria-label={s.ongoing ? 'In progress' : 'Up next'}
      className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,0.97fr)_minmax(0,1.03fr)] lg:items-center lg:gap-10"
    >
      <Link
        href={href}
        tabIndex={-1}
        aria-hidden
        className={`relative block overflow-hidden rounded-3xl bg-black/5 ${isPosterCover(s.coverImage) ? 'aspect-square' : 'aspect-[1.95/1] lg:aspect-[1.43/1]'}`}
      >
        <EventCoverVisual
          coverImage={s.coverImage}
          title={s.title}
          category={s.category}
          subtitle={s.locationName}
          dateLabel={s.dateLabel}
          badgeLabel={s.priceLabel}
          size="poster"
        />
        {!isPosterCover(s.coverImage) && (
          <span className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full bg-[#10110F]/85 px-3 py-1.5 text-[12px] font-medium text-white backdrop-blur-md lg:left-5 lg:top-5">
            <span className="size-1.5 rounded-full bg-[#F4EB7A]" />
            {s.ongoing ? 'In progress' : 'Up next'}
          </span>
        )}
      </Link>
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-2 text-[14px] font-medium tracking-[-0.01em] text-[#50514C]">
          <div className="flex min-w-0 items-start gap-2">
            <CalendarDays className="mt-0.5 size-[17px] shrink-0" aria-hidden />
            <span className="text-balance">
              {s.dateLabel} · <span className="inline-block">{s.timeLabel}</span>
            </span>
          </div>
          <div className="-my-1.5 -mr-2">
            <SessionMenu id={s.id} slug={s.slug} title={s.title} />
          </div>
        </div>
        <h2 className="mt-1.5 text-balance break-words text-[clamp(27px,7.9vw,36px)] font-semibold leading-[1.05] tracking-[-0.05em] [overflow-wrap:anywhere] lg:mt-2 lg:text-[clamp(36px,3vw,42px)]">
          <Link className="hover:underline hover:decoration-2 hover:underline-offset-4" href={href}>
            {s.title}
          </Link>
        </h2>
        <p className="mt-2.5 flex gap-2 text-[14px] leading-snug text-[#585953] lg:mt-3 lg:text-[15px]">
          <MapPin className="mt-0.5 size-[17px] shrink-0" aria-hidden />
          <span>
            {s.locationName} · {s.priceLabel}
          </span>
        </p>
        <div className="mt-5 border-t border-black/10 pt-4 lg:mt-6 lg:pt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
            <p className="font-medium">
              <span className="text-xl font-semibold tracking-[-0.04em]">{s.confirmed}</span>
              {s.capacity !== null ? ' of ' + s.capacity : ''} booked
            </p>
            <p className="font-medium text-[#585953]">
              {s.spotsLeft === 0
                ? 'Fully booked'
                : s.spotsLeft === null
                  ? 'No limit'
                  : s.spotsLeft === 1
                    ? '1 spot left'
                    : s.spotsLeft + ' spots left'}
            </p>
          </div>
          {s.capacity !== null && s.capacity > 0 && (
            <div className="mt-2.5 flex h-1.5 overflow-hidden rounded-full bg-black/10" aria-hidden>
              <div className="h-full rounded-full bg-[#161713]" style={{ width: ratio + '%' }} />
              {s.held > 0 && (
                <div
                  className="h-full bg-[#948849]"
                  style={{ width: (100 * s.held) / s.capacity + '%' }}
                />
              )}
            </div>
          )}
          <p className="mt-2.5 text-[13px] tabular-nums text-[#555650]">
            {[
              s.checkedIn + ' checked in',
              s.waiting + ' on waitlist',
              s.held > 0 && s.held + ' held',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className="mt-5 grid grid-cols-[1.22fr_1fr] gap-2.5 text-sm font-semibold tracking-[-0.01em] lg:mt-6 lg:gap-3 lg:text-[15px]">
          <Link
            href={href}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#F4EB7A] text-black hover:bg-[#EBE063]"
          >
            Manage guests
            <ArrowRight className="size-[17px]" aria-hidden />
          </Link>
          <Link
            href={href + '?checkin=1'}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-black/25 hover:border-black"
          >
            <ScanLine className="size-[18px]" aria-hidden />
            Check in
          </Link>
        </div>
      </div>
    </article>
  )
}

function SessionRow({ session: s }: { session: HostSessionSummary }) {
  const past = s.view === 'past'
  const href = `/host/events/${s.id}` + (past ? '/recap' : '')
  return (
    <li className="flex items-center gap-3 py-4 lg:gap-5 lg:py-5">
      <div className="size-[68px] shrink-0 overflow-hidden rounded-2xl bg-black/5 max-[360px]:size-14 sm:size-20 lg:aspect-[1.45/1] lg:h-[82px] lg:w-auto">
        <EventCoverVisual
          coverImage={s.coverImage}
          title={s.title}
          category={s.category}
          size="thumb"
        />
      </div>
      <Link href={href} className="group min-w-0 flex-1">
        <p className="text-xs font-medium text-[#5D5E57] lg:text-[13px]">
          {s.dateLabel} ·{' '}
          <span className="inline-block sm:hidden">
            {s.timeLabel.split(' – ')[0].replace(' SGT', '')}
          </span>
          <span className="hidden sm:inline">{s.timeLabel}</span>
        </p>
        <h3 className="mt-1 text-balance text-[17px] font-semibold leading-tight tracking-[-0.03em] [overflow-wrap:anywhere] group-hover:underline lg:text-xl">
          {s.title}
        </h3>
        <p className="mt-1 hidden text-sm text-[#585953] sm:block">
          {s.locationName} · {s.priceLabel}
        </p>
        <div className="lg:hidden">
          <BookingSummary session={s} />
        </div>
        {past && (
          <span className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-semibold lg:hidden">
            View recap <ArrowRight aria-hidden className="size-3.5" />
          </span>
        )}
      </Link>
      <div className="hidden w-[230px] shrink-0 lg:block">
        <BookingSummary session={s} />
      </div>
      <Link
        href={href}
        aria-label={(past ? 'View recap for ' : 'Manage guests for ') + s.title}
        className="hidden min-h-11 items-center gap-1 rounded-full border border-black/20 px-4 text-sm font-medium hover:border-black lg:inline-flex"
      >
        {past ? 'View recap' : 'Guest list'}
        <ChevronRight className="size-4" aria-hidden />
      </Link>
      <div className="-mr-2">
        <SessionMenu id={s.id} slug={s.slug} title={s.title} />
      </div>
    </li>
  )
}

export function HostSessions({
  sessions,
  latestClub,
  initialView = 'upcoming',
}: {
  initialView?: HostSessionView
  sessions: HostSessionSummary[]
  latestClub?: { slug: string; name: string; status: 'pending' | 'approved' } | null
}) {
  const [view, setView] = useState<HostSessionView>(initialView)
  const [search, setSearch] = useState('')
  const [searching, setSearching] = useState(false)
  const term = search.trim().toLowerCase()
  const current = sessions
    .filter((s) => s.view === view)
    .sort((a, b) =>
      view === 'upcoming'
        ? a.startsAt.localeCompare(b.startsAt)
        : b.startsAt.localeCompare(a.startsAt),
    )
  const filtered = current.filter(
    (s) =>
      !term ||
      [s.title, s.locationName, s.dateLabel].some((value) => value.toLowerCase().includes(term)),
  )
  const next = view === 'upcoming' && !term ? filtered[0] : undefined
  const rows = next ? filtered.slice(1) : filtered
  const active = sessions.filter((s) => s.view !== 'cancelled')
  const history = [
    ['Sessions hosted', active.filter((s) => s.view === 'past').length],
    ['Total bookings', active.reduce((sum, s) => sum + s.confirmed, 0)],
    ['Total check-ins', active.reduce((sum, s) => sum + s.checkedIn, 0)],
    [
      'Waiting for a spot',
      active.filter((s) => s.view === 'upcoming').reduce((sum, s) => sum + s.waiting, 0),
    ],
  ] as const
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[clamp(27px,7.8vw,36px)] font-semibold leading-tight tracking-[-0.055em] lg:text-[46px]">
          My sessions
        </h1>
        <Link
          href="/host/new"
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 text-[13px] font-semibold tracking-tight text-white hover:bg-[#30312E] max-[350px]:px-3 sm:px-5 sm:text-[15px]"
        >
          <Plus className="size-[17px]" aria-hidden />
          New session
        </Link>
      </div>
      {latestClub && (
        <Link
          href={'/host/setup?club=' + encodeURIComponent(latestClub.slug)}
          className="mt-5 flex min-h-14 items-center gap-3 rounded-2xl border border-black/10 bg-white px-4 py-3 text-sm hover:border-black/30"
        >
          {latestClub.status === 'approved' ? (
            <CheckCircle2 className="size-5 shrink-0 text-[#296146]" aria-hidden />
          ) : (
            <Clock3 className="size-5 shrink-0" aria-hidden />
          )}
          <span className="min-w-0 flex-1">
            <span className="block font-semibold [overflow-wrap:anywhere]">{latestClub.name}</span>
            <span className="text-[13px] text-[#555650]">
              {latestClub.status === 'approved' ? 'Club linked' : 'Claim in review'}
            </span>
          </span>
          <span className="hidden font-medium sm:inline">Organiser setup</span>
          <ChevronRight className="size-4 shrink-0" aria-hidden />
        </Link>
      )}
      {sessions.length === 0 ? (
        <div className="mt-7 rounded-3xl border border-black/10 px-5 py-14 text-center">
          <h2 className="text-2xl font-semibold tracking-tight">Ready for your first session?</h2>
          <p className="mx-auto mt-2 max-w-sm text-[15px] text-[#555650]">
            Once you publish, you’ll see bookings here and can check guests in as they arrive.
          </p>
          <Link
            href={
              latestClub ? '/host/setup?club=' + encodeURIComponent(latestClub.slug) : '/host/setup'
            }
            className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#F4EB7A] px-5 text-[15px] font-semibold"
          >
            {latestClub ? 'Continue setup' : 'Get started'}{' '}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-5 mt-3 flex min-w-0 items-center justify-between gap-1 border-b border-black/15 lg:mb-7 lg:mt-5">
            <div
              className="flex min-w-0 items-center gap-[clamp(10px,3.6vw,30px)]"
              role="group"
              aria-label="Session status"
            >
              {views.map((t) => (
                <button
                  type="button"
                  key={t.key}
                  aria-pressed={view === t.key}
                  onClick={() => {
                    setView(t.key)
                    const url = new URL(window.location.href)
                    if (t.key === 'upcoming') url.searchParams.delete('view')
                    else url.searchParams.set('view', t.key)
                    window.history.replaceState(null, '', url)
                    setSearch('')
                  }}
                  className="relative -mb-px flex h-12 items-center gap-1.5 border-b-2 border-transparent text-[13px] font-medium text-[#63645D] hover:text-black aria-pressed:border-black aria-pressed:text-black max-[355px]:text-xs sm:gap-2 sm:text-[15px]"
                >
                  {t.label}{' '}
                  <span className="text-xs tabular-nums text-[#63645D] sm:text-[13px]">
                    {sessions.filter((s) => s.view === t.key).length}
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-label={searching ? 'Close search' : 'Search sessions'}
              aria-expanded={searching}
              onClick={() => {
                setSearching(!searching)
                setSearch('')
              }}
              className="-mr-2 inline-flex size-11 shrink-0 items-center justify-center gap-2 text-sm font-medium text-[#585953] hover:text-black sm:mr-0 sm:w-auto"
            >
              {searching ? (
                <X className="size-[18px]" aria-hidden />
              ) : (
                <Search className="size-[18px]" aria-hidden />
              )}
              <span className="hidden sm:inline">{searching ? 'Close' : 'Search'}</span>
            </button>
          </div>
          {searching && (
            <div className="relative mb-4">
              <Search className="absolute left-4 top-3.5 size-[18px] text-[#585953]" aria-hidden />
              <input
                aria-label="Find a session"
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSearching(false)
                    setSearch('')
                  }
                }}
                type="search"
                className="h-12 w-full rounded-xl border border-black/15 bg-white pl-11 pr-3 outline-none focus:border-black focus:ring-1 focus:ring-black"
                placeholder="Search by name, venue or date"
              />
            </div>
          )}
          {view === 'past' && !searching && <PassportLink role="hosted" className="mb-5" />}
          {next && <FeaturedSession session={next} />}
          {rows.length > 0 && (
            <section className={next ? 'mt-8 lg:mt-10' : ''}>
              {next && (
                <h2 className="mb-2 text-[21px] font-semibold tracking-[-0.04em] lg:mb-3 lg:text-[26px]">
                  Coming up
                </h2>
              )}
              <ul
                className={`divide-y divide-black/10 border-b border-black/10 ${next || searching ? 'border-t' : ''}`}
              >
                {rows.map((s) => (
                  <SessionRow key={s.id} session={s} />
                ))}
              </ul>
            </section>
          )}
          {!filtered.length && (
            <div className="py-14 text-center">
              <p className="text-xl font-semibold tracking-tight">
                {term ? 'No sessions found' : `No ${view} sessions`}
              </p>
              {term ? (
                <button
                  type="button"
                  className="mt-2 min-h-11 text-sm font-semibold underline underline-offset-4"
                  onClick={() => setSearch('')}
                >
                  Clear search
                </button>
              ) : view === 'upcoming' ? (
                <Link
                  href="/host/new"
                  className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#F4EB7A] px-5 text-sm font-semibold"
                >
                  {latestClub ? 'Continue setup' : 'Get started'} <ArrowRight className="size-4" />
                </Link>
              ) : null}
            </div>
          )}
          {view === 'upcoming' && !searching && <PassportLink role="hosted" className="mt-6" />}
          <section aria-labelledby="history" className="mt-9 lg:mt-12">
            <h2
              id="history"
              className="text-[21px] font-semibold tracking-[-0.04em] lg:text-[26px]"
            >
              Hosting overview
            </h2>
            <dl className="mt-3 grid grid-cols-2 gap-y-5 border-y border-black/10 py-5 sm:grid-cols-4">
              {history.map(([label, value]) => (
                <div
                  key={label}
                  className="pl-4 first:pl-0 even:border-l even:border-black/10 max-sm:odd:pl-0 sm:border-l sm:border-black/10 sm:pl-6 sm:first:border-none"
                >
                  <dt className="text-[13px] text-[#585953] sm:text-sm">{label}</dt>
                  <dd className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </>
      )}
    </>
  )
}
