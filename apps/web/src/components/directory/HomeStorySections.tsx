'use client'

import Link from 'next/link'
import { ArrowRight, ArrowUpRight, MapPin, Sparkles } from 'lucide-react'
import { formatJoinPlatform } from '@/lib/directory-constants'
import { formatSgd } from '@/lib/hosted-events'
import { getActivityShortLabel, getEventTimeInfo, type LiveMapEvent } from '@/lib/live-map'
import { isPosterCover } from '@/lib/poster-studio'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import { BookingLegend, ExternalTag, NativePassBadge } from '@/components/directory/BookingBadge'

function appendSweatbuddiesUtm(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl)
    if (!parsed.searchParams.has('utm_source')) {
      parsed.searchParams.set('utm_source', 'sweatbuddies')
    }
    if (!parsed.searchParams.has('utm_medium')) {
      parsed.searchParams.set('utm_medium', 'home_featured')
    }
    return parsed.toString()
  } catch {
    return rawUrl
  }
}

interface HomeStorySectionsProps {
  featuredEvents: LiveMapEvent[]
  totalEventsCount: number
  totalClubsCount: number
  nowMs: number
  onFocusOnMap: (eventId: string) => void
}

const BENTO_STEPS = [
  {
    num: '[ 01 ]',
    title: 'Explore',
    body: 'From sunrise 5Ks to padel mixers and outdoor mat Pilates — browse verified sessions live on the map.',
  },
  {
    num: '[ 02 ]',
    title: 'Tap in',
    body: 'Pick your pace group, sign the 1-tap digital waiver, and get your instant QR pass. Zero app downloads.',
  },
  {
    num: '[ 03 ]',
    title: 'Show up',
    body: 'Check live weather beacons before stepping out, move with a welcoming local crew, and grab coffee after.',
  },
] as const

export function HomeStorySections({
  featuredEvents,
  totalEventsCount,
  totalClubsCount,
  nowMs,
  onFocusOnMap,
}: HomeStorySectionsProps) {
  // Sessions bookable on SweatBuddies lead the row; external listings follow in time order.
  const cards = [
    ...featuredEvents.filter((ev) => ev.hostedEventSlug),
    ...featuredEvents.filter((ev) => !ev.hostedEventSlug),
  ].slice(0, 10)
  const nativeCardCount = cards.filter((ev) => ev.hostedEventSlug).length

  return (
    <div>
      {/* SECTION 3: Pure Black Manifesto + Live Stats Band */}
      <section className="w-full bg-[#000000] text-[#FAFAFA]">
        <div className="mx-auto grid max-w-[1440px] gap-8 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-4">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#F4EB7A]">
              [ About us ]
            </p>
          </div>

          <div className="lg:col-span-8 lg:max-w-2xl">
            <p className="text-xl font-normal leading-[1.35] tracking-[-0.02em] text-[#F4EB7A] sm:text-[26px]">
              Your meeting point for real outdoor movement and people who actually show up. No gym
              contracts, no awkward group chats — pick a session that fits your pace, and we handle
              the rest.
            </p>

            <div className="mt-10 grid grid-cols-3 gap-6 border-t border-white/15 pt-8 sm:gap-10">
              <div>
                <p className="text-2xl font-semibold tabular-nums tracking-[-0.03em] text-[#F4EB7A] sm:text-3xl">
                  +{Math.max(totalEventsCount, 25)}
                </p>
                <p className="mt-1.5 text-xs leading-snug text-white/70">
                  Live sessions happening this week.
                </p>
              </div>
              <div>
                <p className="text-2xl font-semibold tabular-nums tracking-[-0.03em] text-[#F4EB7A] sm:text-3xl">
                  +{Math.max(totalClubsCount, 20)}
                </p>
                <p className="mt-1.5 text-xs leading-snug text-white/70">
                  Independent local crews &amp; hosts.
                </p>
              </div>
              <div>
                <p className="text-2xl font-semibold tabular-nums tracking-[-0.03em] text-[#F4EB7A] sm:text-3xl">
                  100%
                </p>
                <p className="mt-1.5 text-xs leading-snug text-white/70">
                  Solo-friendly &amp; zero app download.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: Crisp Gallery White Editorial Canvas — Upcoming Cards + Asymmetric Bento Grid */}
      <div className="bg-white text-[#0A0A0A]">
        {/* Swipeable Upcoming Sessions */}
        {cards.length > 0 && (
          <section className="mx-auto w-full max-w-[1440px] border-b border-[#0A0A0A]/10 px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#525252]">
                  [ Happening soon ]
                </p>
                <h2 className="mt-1.5 text-2xl font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-3xl">
                  Join a session this week.
                </h2>
              </div>
              <Link
                href="/this-week"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525252] underline underline-offset-4 transition-colors hover:text-[#0A0A0A]"
              >
                Full 7-day schedule
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <BookingLegend nativeCount={nativeCardCount} className="mt-4" />

            <div className="no-scrollbar mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 pt-1">
              {cards.map((ev) => {
                const info = getEventTimeInfo(ev.startsAtIso, nowMs, ev.endsAtIso)
                const activityTag = getActivityShortLabel({
                  category: ev.category,
                  title: ev.title,
                  clubName: ev.clubName,
                })
                const isPoster = isPosterCover(ev.coverImage)
                const totalGoing = ev.confirmedRsvpCount + ev.pulseCount
                const avatarLetters =
                  ev.recentNames.length > 0
                    ? ev.recentNames.slice(0, 4).map((n) => n.trim().charAt(0).toUpperCase() || 'S')
                    : []

                return (
                  <article
                    key={ev.id}
                    className={`flex w-[274px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border bg-white transition-all duration-200 sm:w-[296px] ${
                      ev.hostedEventSlug
                        ? 'border-2 border-[#0A0A0A] shadow-[0_8px_24px_rgba(10,10,10,0.12)]'
                        : 'border-[#0A0A0A]/12 hover:border-[#0A0A0A]/35'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onFocusOnMap(ev.id)}
                      className="group relative aspect-[16/10] w-full overflow-hidden bg-[#EFECE5] text-left"
                    >
                      <EventCoverVisual
                        coverImage={ev.coverImage}
                        title={ev.title}
                        category={ev.category}
                        subtitle={ev.place}
                        dateLabel={info.compactPinLabel}
                        size="card"
                        className="transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                      {!isPoster && (
                        <>
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0A0A]/50 via-transparent to-transparent" />
                          <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur ${
                                info.isLivePulse
                                  ? 'bg-[#0A0A0A]/90 text-[#F4EB7A]'
                                  : 'bg-white/95 text-[#0A0A0A]'
                              }`}
                            >
                              {info.isLivePulse && (
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                              )}
                              {activityTag} · {info.compactPinLabel}
                            </span>
                            {ev.priceCents !== null && (
                              <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#0A0A0A] backdrop-blur">
                                {formatSgd(ev.priceCents)}
                              </span>
                            )}
                          </div>
                        </>
                      )}
                    </button>

                    <div className="flex flex-1 flex-col p-4">
                      <div className="mb-2">
                        {ev.hostedEventSlug ? (
                          <NativePassBadge />
                        ) : (
                          <ExternalTag platform={ev.externalUrl ? formatJoinPlatform(ev.joinPlatform) : null} />
                        )}
                      </div>
                      <p className="truncate font-mono text-[10px] font-medium uppercase tracking-wider text-[#525252]">
                        {ev.clubName}
                      </p>
                      <h3 className="mt-1 line-clamp-1 text-[15px] font-semibold tracking-[-0.015em] text-[#0A0A0A]">
                        {ev.title}
                      </h3>
                      <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-[#6B665E]">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8A847A]" />
                        <span className="truncate">{ev.place}</span>
                      </p>

                      <div className="mt-3.5 flex items-center gap-2.5">
                        {avatarLetters.length > 0 && (
                          <div className="flex -space-x-2">
                            {avatarLetters.map((letter, idx) => (
                              <span
                                key={`${ev.id}-av-${idx}`}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#0A0A0A] text-[10px] font-semibold text-[#F4EB7A]"
                              >
                                {letter}
                              </span>
                            ))}
                          </div>
                        )}
                        <p className="truncate text-xs font-medium text-[#57534E]">
                          {totalGoing > 0 ? (
                            <>
                              <strong className="text-[#0A0A0A]">{totalGoing} going</strong>
                              {ev.soloCount > 0 ? ` · ${ev.soloCount} solo` : ''}
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#6B665E]">
                              <Sparkles className="h-3 w-3" />
                              {ev.hostedEventSlug ? 'Solo-friendly · waiver signed inline' : 'Solo-friendly crew'}
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#0A0A0A]/10 pt-3">
                        <button
                          type="button"
                          onClick={() => onFocusOnMap(ev.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-full px-2 text-xs font-medium text-[#525252] transition-colors hover:bg-[#FAF9F5] hover:text-[#0A0A0A]"
                        >
                          See on map
                        </button>

                        {ev.hostedEventSlug ? (
                          <Link
                            href={`/e/${ev.hostedEventSlug}`}
                            className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0A0A0A] px-3.5 text-xs font-semibold text-[#F4EB7A] transition-colors hover:bg-[#262626]"
                          >
                            {ev.isFull
                              ? 'Waitlist'
                              : ev.priceCents && ev.priceCents > 0
                                ? `Ticket · ${formatSgd(ev.priceCents)}`
                                : 'RSVP'}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        ) : ev.externalUrl ? (
                          <a
                            href={appendSweatbuddiesUtm(ev.externalUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-[#0A0A0A]/15 bg-white px-3 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] hover:bg-[#FAF9F5]"
                          >
                            {formatJoinPlatform(ev.joinPlatform)}
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                        ) : null}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          </section>
        )}

        {/* SECTION 5: Asymmetric Editorial Bento Grid ("[ 01 ] / [ 02 ] / [ 03 ] + Lifestyle Photo CTA") */}
        <section className="mx-auto w-full max-w-[1440px] px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <h2 className="max-w-xl text-2xl font-semibold leading-[1.12] tracking-[-0.03em] text-[#0A0A0A] sm:text-4xl">
              Joining an outdoor crew and hosting your own has never been easier.
            </h2>
            <p className="shrink-0 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#525252]">
              [ How it works ]
            </p>
          </div>

          {/* Asymmetric 3-column bento matching reference rhythm */}
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Row 1: [01] and [02] */}
            <div className="flex min-h-[220px] flex-col justify-between rounded-xl border border-[#0A0A0A]/12 bg-white p-6">
              <div>
                <p className="font-mono text-xs text-[#525252]">{BENTO_STEPS[0].num}</p>
                <h3 className="mt-1.5 text-xl font-medium tracking-[-0.02em] text-[#0A0A0A]">
                  {BENTO_STEPS[0].title}
                </h3>
              </div>
              <p className="mt-8 text-xs leading-relaxed text-[#57534E] sm:text-sm">
                {BENTO_STEPS[0].body}
              </p>
            </div>

            <div className="flex min-h-[220px] flex-col justify-between rounded-xl border border-[#0A0A0A]/12 bg-white p-6">
              <div>
                <p className="font-mono text-xs text-[#525252]">{BENTO_STEPS[1].num}</p>
                <h3 className="mt-1.5 text-xl font-medium tracking-[-0.02em] text-[#0A0A0A]">
                  {BENTO_STEPS[1].title}
                </h3>
              </div>
              <p className="mt-8 text-xs leading-relaxed text-[#57534E] sm:text-sm">
                {BENTO_STEPS[1].body}
              </p>
            </div>

            {/* Spacer on desktop to echo reference's asymmetric offset */}
            <div className="hidden lg:block" aria-hidden="true" />
            <div className="hidden lg:block" aria-hidden="true" />

            {/* Row 2: [03] + Editorial Lifestyle Photo Card with Floating Butter Yellow Pill */}
            <div className="flex min-h-[220px] flex-col justify-between rounded-xl border border-[#0A0A0A]/12 bg-white p-6">
              <div>
                <p className="font-mono text-xs text-[#525252]">{BENTO_STEPS[2].num}</p>
                <h3 className="mt-1.5 text-xl font-medium tracking-[-0.02em] text-[#0A0A0A]">
                  {BENTO_STEPS[2].title}
                </h3>
              </div>
              <p className="mt-8 text-xs leading-relaxed text-[#57534E] sm:text-sm">
                {BENTO_STEPS[2].body}
              </p>
            </div>

            <div className="group relative min-h-[250px] overflow-hidden rounded-xl bg-[#0A0A0A] sm:min-h-[220px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/brand/bento-sea-pilates.jpg"
                alt="Outdoor beachfront mat Pilates and social fitness session in Bali"
                className="absolute inset-0 h-full w-full object-cover object-[50%_58%] transition-transform duration-500 group-hover:scale-[1.03]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0A0A]/65 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2">
                <Link
                  href="/host/new"
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-[#F4EB7A] px-4 text-xs font-semibold text-[#0A0A0A] shadow-md transition-colors hover:bg-[#EBE063]"
                >
                  Host a session
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/host"
                  className="inline-flex h-9 items-center rounded-full border border-white/30 bg-[#0A0A0A]/55 px-3.5 text-xs font-medium text-white backdrop-blur-xs transition-colors hover:border-[#F4EB7A] hover:text-[#F4EB7A]"
                >
                  Host workspace
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
