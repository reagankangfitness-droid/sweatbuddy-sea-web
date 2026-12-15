import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight, CalendarDays, Info, MapPin } from 'lucide-react'
import { getPublishedCommunities, type DirectoryCommunity } from '@/lib/directory'
import { DIRECTORY_CATEGORIES, getCategoryLabel, formatJoinPlatform } from '@/lib/directory-constants'
import { formatSgd } from '@/lib/hosted-events'
import {
  ROTATING_CLUBS,
  SEED_CONFIRMED_ON,
  formatSessionTime,
  getUpcomingSessions,
  oldestConfirmation,
} from '@/lib/weekly-sessions'
import { getLiveScheduleRows } from '@/lib/session-store'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { BookingLegend, NativePassBadge } from '@/components/directory/BookingBadge'

export const revalidate = 900

export const metadata: Metadata = {
  title: 'This Week',
  description:
    'Free and social run clubs, racquet socials, and outdoor workouts happening over the next 7 days.',
  alternates: {
    canonical: '/this-week',
  },
}

const DAY_LABELS: Record<string, string> = {
  sun: 'Sunday', mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday',
}

// One-off events link straight to the page where people sign up.
function eventLinkLabel(url: string): string {
  if (/meetup\.com/.test(url)) return 'Meetup'
  if (/lu\.ma|luma\.com/.test(url)) return 'Luma'
  if (/eventbrite\./.test(url)) return 'Eventbrite'
  if (/yourtessera\.com/.test(url)) return 'Tickets'
  if (/t\.me\//.test(url)) return 'Telegram'
  return 'Details'
}

function dayHeading(date: string, weekday: string, index: number) {
  const [, m, d] = date.split('-').map(Number)
  const month = new Date(Date.UTC(2000, m - 1, 1)).toLocaleString('en-SG', { month: 'short', timeZone: 'UTC' })
  const label = index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : DAY_LABELS[weekday]
  return { label, sub: `${index <= 1 ? DAY_LABELS[weekday].slice(0, 3) + ' · ' : ''}${d} ${month}` }
}

export default async function ThisWeekPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>
}) {
  const { category } = await searchParams
  const [communities, scheduleRows] = await Promise.all([getPublishedCommunities(), getLiveScheduleRows()])
  const bySlug = new Map<string, DirectoryCommunity>(communities.map((c) => [c.slug, c]))
  const activeCategory = DIRECTORY_CATEGORIES.some((c) => c.slug === category) ? category : undefined

  const days = getUpcomingSessions(scheduleRows).map((day) => ({
    ...day,
    sessions: day.sessions
      .filter((s) => {
        const club = bySlug.get(s.slug)
        // Approved events from organisers that are not listed communities carry their own name and category.
        if (!club && !s.hostName) return false
        return !activeCategory || (club?.category ?? s.category) === activeCategory
      })
      // Sessions bookable on SweatBuddies lead each day; the rest keep their time order.
      .sort((a, b) => Number(Boolean(b.hostedEventSlug)) - Number(Boolean(a.hostedEventSlug))),
  }))
  const total = days.reduce((n, d) => n + d.sessions.length, 0)
  const nativeHostCount = days.reduce(
    (n, d) => n + d.sessions.filter((s) => Boolean(s.hostedEventSlug)).length,
    0,
  )
  const rotating = ROTATING_CLUBS.filter((r) => {
    const club = bySlug.get(r.slug)
    return club && (!activeCategory || club.category === activeCategory)
  })
  const latestConfirmedOn = scheduleRows
    .map((r) => r.confirmedAt)
    .filter((value): value is string | Date => Boolean(value))
    .map((value) => new Date(value).getTime())
    .reduce((max, ts) => (ts > max ? ts : max), new Date(oldestConfirmation(scheduleRows) ?? SEED_CONFIRMED_ON).getTime())

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0A0A0A]">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-20 pt-8 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#737373]">Next 7 days</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">This week</h1>
          </div>
          <Link
            href="/host/new"
            className="inline-flex h-10 w-fit items-center gap-1.5 rounded-full border border-black/15 bg-white px-4 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] hover:bg-[#F6F6F5]"
          >
            Host a session
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <p className="mt-3 text-base leading-7 text-[#404040]">
          {total} sessions you can just show up to (or book), from clubs with a fixed weekly time and place.
        </p>

        <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
          <Link
            href="/this-week"
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium ${!activeCategory ? 'bg-[#0A0A0A] text-white' : 'bg-[#F6F6F5] text-[#0A0A0A] hover:bg-[#EDEDEC]'}`}
          >
            All
          </Link>
          {DIRECTORY_CATEGORIES.map((c) => (
            <Link
              key={c.slug}
              href={`/this-week?category=${c.slug}`}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium ${activeCategory === c.slug ? 'bg-[#0A0A0A] text-white' : 'bg-[#F6F6F5] text-[#0A0A0A] hover:bg-[#EDEDEC]'}`}
            >
              {c.label}
            </Link>
          ))}
        </div>

        <div className="mt-5 flex flex-col gap-2.5 rounded-2xl border border-black/10 bg-[#F6F6F5] p-4 text-sm leading-6 text-[#404040] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0A0A0A]" />
            <p>
              <span className="font-semibold text-[#0A0A0A]">Live schedule</span>
              {nativeHostCount > 0 ? ` · ${nativeHostCount} host-verified` : ''} · updated{' '}
              {new Date(latestConfirmedOn).toLocaleDateString('en-SG', {
                day: 'numeric',
                month: 'short',
              })}
              . Community-listed times can shift for weather or holidays.
            </p>
          </div>
          <Link
            href="/host/new"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#0A0A0A] underline underline-offset-4 hover:opacity-75"
          >
            Organize a club? Publish live
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <BookingLegend nativeCount={nativeHostCount} className="mt-4 px-1" />

        <div className="mt-8 space-y-10">
          {days.map((day, i) => {
            const h = dayHeading(day.date, day.weekday, i)
            return (
              <section key={day.date} aria-labelledby={`d-${day.date}`}>
                <div className="flex items-baseline justify-between border-b border-black/10 pb-2">
                  <h2 id={`d-${day.date}`} className="text-lg font-semibold tracking-[-0.02em]">
                    {h.label} <span className="ml-1 font-mono text-xs font-normal text-[#737373]">{h.sub}</span>
                  </h2>
                  {day.holiday && (
                    <span className="rounded-full bg-[#0A0A0A] px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-white">
                      {day.holiday} · plans may change
                    </span>
                  )}
                </div>
                {day.sessions.length === 0 ? (
                  <p className="py-4 text-sm text-[#737373]">No fixed sessions. Try a club from the list below.</p>
                ) : (
                  <ul className="divide-y divide-black/5">
                    {day.sessions.map((s) => {
                      const club = bySlug.get(s.slug)
                      const categorySlug = club?.category ?? s.category
                      return (
                        <li
                          key={`${s.id}-${s.date}`}
                          className={`grid grid-cols-[84px_1fr] gap-3 py-4 sm:grid-cols-[96px_1fr_auto] sm:items-center ${
                            s.hostedEventSlug ? '-mx-3 rounded-2xl border-l-4 border-[#F4EB7A] bg-white px-3 shadow-sm' : ''
                          }`}
                        >
                          <div className="font-mono text-sm font-semibold">
                            {s.approxTime ? '~' : ''}
                            {formatSessionTime(s.start, s.end)}
                          </div>
                          <div className="min-w-0">
                            {club ? (
                              <Link href={`/communities/${club.slug}`} className="font-semibold hover:underline">
                                {club.name}
                              </Link>
                            ) : (
                              <span className="font-semibold">{s.hostName}</span>
                            )}
                            {categorySlug && (
                              <span className="ml-2 font-mono text-[10px] uppercase tracking-wider text-[#737373]">
                                {getCategoryLabel(categorySlug)}
                              </span>
                            )}
                            <p className="mt-0.5 text-sm text-[#404040]">
                              {s.kind === 'ONE_OFF' && (
                                <span className="mr-1.5 rounded-full bg-[#0A0A0A] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-white">
                                  One-off
                                </span>
                              )}
                              {s.title}
                              {s.hostedEventSlug && (
                                <span className="ml-1.5">
                                  <NativePassBadge />
                                </span>
                              )}
                            </p>
                            <p className="mt-1 flex items-start gap-1 text-sm text-[#525252]">
                              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span>
                                {s.place}
                                {s.note ? ` · ${s.note}` : ''}
                              </span>
                            </p>
                          </div>
                          {s.hostedEventSlug ? (
                            <Link
                              href={`/e/${s.hostedEventSlug}`}
                              className="col-start-2 inline-flex h-10 w-fit items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#262626] sm:col-start-3"
                            >
                              {s.hostedEventPriceCents && s.hostedEventPriceCents > 0
                                ? `Get ticket · ${formatSgd(s.hostedEventPriceCents)}`
                                : '1-tap RSVP'}
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          ) : s.eventUrl || club ? (
                            <a
                              href={s.eventUrl ?? club!.primaryJoinUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="col-start-2 inline-flex w-fit items-center gap-1 rounded-full border border-black/15 px-3.5 py-2 text-sm font-medium hover:border-[#0A0A0A] hover:bg-[#F6F6F5] sm:col-start-3"
                            >
                              {s.eventUrl ? eventLinkLabel(s.eventUrl) : formatJoinPlatform(club!.joinPlatform)}
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </a>
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            )
          })}
        </div>

        {rotating.length > 0 && (
          <section className="mt-14">
            <h2 className="flex items-center gap-2 text-lg font-semibold tracking-[-0.02em]">
              <CalendarDays className="h-5 w-5" />
              Also on, but the time or place changes
            </h2>
            <p className="mt-1 text-sm text-[#525252]">These clubs post details each week. Tap through for the latest.</p>
            <ul className="mt-4 divide-y divide-black/5 rounded-2xl border border-black/10">
              {rotating.map((r) => {
                const club = bySlug.get(r.slug)!
                return (
                  <li key={r.slug} className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <Link href={`/communities/${club.slug}`} className="font-semibold hover:underline">
                        {club.name}
                      </Link>
                      <p className="mt-0.5 text-sm text-[#525252]">{r.reason}</p>
                    </div>
                    <a
                      href={club.primaryJoinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-black/15 px-3.5 py-2 text-sm font-medium hover:border-[#0A0A0A] hover:bg-[#F6F6F5]"
                    >
                      {formatJoinPlatform(club.joinPlatform)}
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  )
}
