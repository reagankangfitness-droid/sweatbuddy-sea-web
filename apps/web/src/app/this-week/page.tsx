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

export const revalidate = 900

export const metadata: Metadata = {
  title: 'This Week in Singapore',
  description:
    'Free and social run clubs, racquet socials and outdoor workouts happening in Singapore over the next 7 days.',
}

const DAY_LABELS: Record<string, string> = {
  sun: 'Sunday',
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
}

function dayHeading(date: string, weekday: string, index: number) {
  const [, m, d] = date.split('-').map(Number)
  const month = new Date(Date.UTC(2000, m - 1, 1)).toLocaleString('en-SG', {
    month: 'short',
    timeZone: 'UTC',
  })
  const label = index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : DAY_LABELS[weekday]
  return {
    label,
    sub: `${index <= 1 ? DAY_LABELS[weekday].slice(0, 3).toUpperCase() + ' // ' : ''}${d} ${month.toUpperCase()}`,
  }
}

export default async function ThisWeekPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>
}) {
  const { category } = await searchParams
  const [communities, scheduleRows] = await Promise.all([
    getPublishedCommunities(),
    getLiveScheduleRows(),
  ])
  const bySlug = new Map<string, DirectoryCommunity>(communities.map((c) => [c.slug, c]))
  const activeCategory = DIRECTORY_CATEGORIES.some((c) => c.slug === category) ? category : undefined

  const days = getUpcomingSessions(scheduleRows).map((day) => ({
    ...day,
    sessions: day.sessions.filter((s) => {
      const club = bySlug.get(s.slug)
      return club && (!activeCategory || club.category === activeCategory)
    }),
  }))
  const total = days.reduce((n, d) => n + d.sessions.length, 0)
  const rotating = ROTATING_CLUBS.filter((r) => {
    const club = bySlug.get(r.slug)
    return club && (!activeCategory || club.category === activeCategory)
  })
  const confirmedOn = oldestConfirmation(scheduleRows) ?? SEED_CONFIRMED_ON

  return (
    <div className="flex min-h-screen flex-col text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-20 pt-8 sm:px-6">
        {/* 2002 Gig / Run-Club Schedule Masthead */}
        <div className="flex flex-col gap-4 border-b-2 border-[#0A0A0A] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#525252]">
              NEXT 7 DAYS // LIVE SINGAPORE BOARD
            </p>
            <h1 className="mt-1.5 text-3xl font-bold uppercase tracking-[-0.03em] sm:text-4xl">
              This Week in Singapore
            </h1>
            <p className="mt-2 text-sm text-[#404040]">
              <span className="bg-[#CCFF00] px-1.5 py-0.5 font-mono text-xs font-bold text-[#0A0A0A]">
                {total} SESSIONS
              </span>{' '}
              you can show up to or RSVP directly, from clubs with fixed weekly times.
            </p>
          </div>
          <Link
            href="/host/new"
            className="zine-btn inline-flex h-10 w-fit items-center gap-1.5 bg-[#CCFF00] px-4 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-[#CCFF00]"
          >
            + Host a session
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
          <Link
            href="/this-week"
            className={`shrink-0 rounded-[2px] border-[1.5px] border-[#0A0A0A] px-3.5 py-2 font-mono text-xs font-bold uppercase tracking-wider transition-all ${
              !activeCategory
                ? 'bg-[#0038FF] text-white shadow-[2px_2px_0_#0A0A0A]'
                : 'bg-white text-[#0A0A0A] hover:bg-[#E6ECFF] hover:text-[#0038FF]'
            }`}
          >
            All
          </Link>
          {DIRECTORY_CATEGORIES.map((c) => (
            <Link
              key={c.slug}
              href={`/this-week?category=${c.slug}`}
              className={`shrink-0 rounded-[2px] border-[1.5px] border-[#0A0A0A] px-3.5 py-2 font-mono text-xs font-bold uppercase tracking-wider transition-all ${
                activeCategory === c.slug
                  ? 'bg-[#0038FF] text-white shadow-[2px_2px_0_#0A0A0A]'
                  : 'bg-white text-[#0A0A0A] hover:bg-[#E6ECFF] hover:text-[#0038FF]'
              }`}
            >
              {c.label}
            </Link>
          ))}
        </div>

        {/* Notice Strip */}
        <div className="mt-5 flex gap-2.5 rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-[#EBEAE4] px-4 py-3 font-mono text-xs leading-5 text-[#262626]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0A0A0A]" />
          <p>
            LAST VERIFIED{' '}
            {new Date(confirmedOn)
              .toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' })
              .toUpperCase()}
            . Clubs occasionally pause for races, rain, or public holidays—check the link before
            heading out.
          </p>
        </div>

        {/* Tabular 7-Day Gig Board */}
        <div className="mt-8 space-y-8">
          {days.map((day, i) => {
            const h = dayHeading(day.date, day.weekday, i)
            return (
              <section key={day.date} aria-labelledby={`d-${day.date}`} className="zine-box overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-[#0A0A0A] bg-[#0A0A0A] px-4 py-2.5 text-white">
                  <h2
                    id={`d-${day.date}`}
                    className="font-mono text-sm font-bold uppercase tracking-wider"
                  >
                    <span className="text-[#CCFF00]">{h.label}</span>{' '}
                    <span className="ml-1.5 text-xs font-normal text-white/75">{h.sub}</span>
                  </h2>
                  {day.holiday && (
                    <span className="rounded-[2px] bg-[#CCFF00] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0A0A0A]">
                      {`${day.holiday} // PLANS MAY CHANGE`}
                    </span>
                  )}
                </div>

                {day.sessions.length === 0 ? (
                  <p className="px-4 py-5 font-mono text-xs text-[#737373]">
                    [NO FIXED SESSIONS SCHEDULED — CHECK ROTATING CLUBS BELOW]
                  </p>
                ) : (
                  <ul className="divide-y divide-black/15">
                    {day.sessions.map((s) => {
                      const club = bySlug.get(s.slug)!
                      return (
                        <li
                          key={`${s.id}-${s.date}`}
                          className="grid grid-cols-[88px_1fr] gap-3 px-4 py-4 transition-colors hover:bg-[#F6F5F0]/80 sm:grid-cols-[112px_1fr_auto] sm:items-center"
                        >
                          <div className="font-mono text-xs font-bold uppercase text-[#0A0A0A] sm:text-sm">
                            {s.approxTime ? '~' : ''}
                            {formatSessionTime(s.start, s.end)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={`/communities/${club.slug}`}
                                className="font-bold text-[#0A0A0A] hover:text-[#0038FF] hover:underline"
                              >
                                {club.name}
                              </Link>
                              <span className="rounded-[2px] border border-black/25 bg-[#F6F5F0] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#404040]">
                                [{getCategoryLabel(club.category)}]
                              </span>
                              {s.kind === 'ONE_OFF' && (
                                <span className="rounded-[2px] bg-[#0A0A0A] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#CCFF00]">
                                  ONE-OFF
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-sm text-[#262626]">{s.title}</p>
                            <p className="mt-1 flex items-start gap-1 text-xs text-[#525252]">
                              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0A0A0A]" />
                              <span>
                                {s.place}
                                {s.note ? ` · ${s.note}` : ''}
                              </span>
                            </p>
                          </div>

                          {s.hostedEventSlug ? (
                            <Link
                              href={`/e/${s.hostedEventSlug}`}
                              className="zine-btn col-start-2 inline-flex h-10 w-fit items-center gap-1.5 bg-[#CCFF00] px-3.5 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-[#CCFF00] sm:col-start-3"
                            >
                              {s.hostedEventPriceCents && s.hostedEventPriceCents > 0
                                ? `Ticket · ${formatSgd(s.hostedEventPriceCents)}`
                                : 'RSVP'}
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          ) : (
                            <a
                              href={club.primaryJoinUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="zine-btn col-start-2 inline-flex h-9 w-fit items-center gap-1 bg-white px-3 font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#CCFF00] sm:col-start-3"
                            >
                              {formatJoinPlatform(club.joinPlatform)}
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </a>
                          )}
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
          <section className="mt-12">
            <div className="zine-box overflow-hidden">
              <div className="border-b-[1.5px] border-[#0A0A0A] bg-[#EBEAE4] px-4 py-3">
                <h2 className="flex items-center gap-2 font-mono text-sm font-bold uppercase tracking-wider text-[#0A0A0A]">
                  <CalendarDays className="h-4 w-4" />
                  Rotating schedules // Check channel weekly
                </h2>
              </div>
              <ul className="divide-y divide-black/15">
                {rotating.map((r) => {
                  const club = bySlug.get(r.slug)!
                  return (
                    <li
                      key={r.slug}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/communities/${club.slug}`}
                          className="font-bold text-[#0A0A0A] hover:text-[#0038FF] hover:underline"
                        >
                          {club.name}
                        </Link>
                        <p className="mt-0.5 text-xs text-[#525252]">{r.reason}</p>
                      </div>
                      <a
                        href={club.primaryJoinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="zine-btn inline-flex h-9 w-fit shrink-0 items-center gap-1 bg-white px-3 font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#CCFF00]"
                      >
                        {formatJoinPlatform(club.joinPlatform)}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </li>
                  )
                })}
              </ul>
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  )
}
