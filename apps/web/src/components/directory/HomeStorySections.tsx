'use client'

import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Check, Hand, MapPin, Sparkles } from 'lucide-react'
import { formatSgd } from '@/lib/hosted-events'
import { getActivityShortLabel, getEventTimeInfo, type LiveMapEvent } from '@/lib/live-map'
import { isPosterCover } from '@/lib/poster-studio'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'

interface HomeStorySectionsProps {
  featuredEvents: LiveMapEvent[]
  totalEventsCount: number
  totalClubsCount: number
  nowMs: number
  myPulses: Record<string, { goingSolo: boolean } | boolean>
  pulseBusyId: string | null
  onTogglePulse: (eventId: string) => void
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
  myPulses,
  pulseBusyId,
  onTogglePulse,
  onFocusOnMap,
}: HomeStorySectionsProps) {
  const cards = featuredEvents.slice(0, 10)

  return (
    <div>
      {/* SECTION 3: Sage Olive Manifesto + Live Stats Band ("The social club" Signature Block) */}
      <section className="w-full bg-[#6B684E] text-[#FAF9F5]">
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

            <div className="mt-10 grid grid-cols-3 gap-6 border-t border-[#F4EB7A]/25 pt-8 sm:gap-10">
              <div>
                <p className="text-2xl font-semibold tabular-nums tracking-[-0.03em] text-[#F4EB7A] sm:text-3xl">
                  +{Math.max(totalEventsCount, 25)}
                </p>
                <p className="mt-1.5 text-xs leading-snug text-[#FAF9F5]/80">
                  Live sessions happening this week.
                </p>
              </div>
              <div>
                <p className="text-2xl font-semibold tabular-nums tracking-[-0.03em] text-[#F4EB7A] sm:text-3xl">
                  +{Math.max(totalClubsCount, 20)}
                </p>
                <p className="mt-1.5 text-xs leading-snug text-[#FAF9F5]/80">
                  Independent local crews &amp; hosts.
                </p>
              </div>
              <div>
                <p className="text-2xl font-semibold tabular-nums tracking-[-0.03em] text-[#F4EB7A] sm:text-3xl">
                  100%
                </p>
                <p className="mt-1.5 text-xs leading-snug text-[#FAF9F5]/80">
                  Solo-friendly &amp; zero app download.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: Crisp Gallery White Editorial Canvas — Upcoming Cards + Asymmetric Bento Grid */}
      <div className="bg-white text-[#171612]">
        {/* Swipeable Upcoming Sessions */}
        {cards.length > 0 && (
          <section className="mx-auto w-full max-w-[1440px] border-b border-[#171612]/10 px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#6B684E]">
                  [ Happening soon ]
                </p>
                <h2 className="mt-1.5 text-2xl font-semibold tracking-[-0.03em] text-[#171612] sm:text-3xl">
                  Join a session this week.
                </h2>
              </div>
              <Link
                href="/this-week"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B684E] underline underline-offset-4 transition-colors hover:text-[#171612]"
              >
                Full 7-day schedule
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="no-scrollbar mt-7 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 pt-1">
              {cards.map((ev) => {
                const info = getEventTimeInfo(ev.startsAtIso, nowMs)
                const activityTag = getActivityShortLabel({
                  category: ev.category,
                  title: ev.title,
                  clubName: ev.clubName,
                })
                const isPoster = isPosterCover(ev.coverImage)
                const totalGoing = ev.confirmedRsvpCount + ev.pulseCount
                const isMyPulse = Boolean(myPulses[ev.id])
                const avatarLetters =
                  ev.recentNames.length > 0
                    ? ev.recentNames.slice(0, 4).map((n) => n.trim().charAt(0).toUpperCase() || 'S')
                    : ['A', 'K', 'M']

                return (
                  <article
                    key={ev.id}
                    className="flex w-[274px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-[#171612]/12 bg-white transition-all duration-200 hover:border-[#171612]/35 sm:w-[296px]"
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
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#171612]/50 via-transparent to-transparent" />
                          <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur ${
                                info.isLivePulse
                                  ? 'bg-[#171612]/90 text-[#F4EB7A]'
                                  : 'bg-white/95 text-[#171612]'
                              }`}
                            >
                              {info.isLivePulse && (
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                              )}
                              {activityTag} · {info.compactPinLabel}
                            </span>
                            {ev.priceCents !== null && (
                              <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#171612] backdrop-blur">
                                {formatSgd(ev.priceCents)}
                              </span>
                            )}
                          </div>
                        </>
                      )}
                    </button>

                    <div className="flex flex-1 flex-col p-4">
                      <p className="truncate font-mono text-[10px] font-medium uppercase tracking-wider text-[#6B684E]">
                        {ev.clubName}
                      </p>
                      <h3 className="mt-1 line-clamp-1 text-[15px] font-semibold tracking-[-0.015em] text-[#171612]">
                        {ev.title}
                      </h3>
                      <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-[#6B665E]">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8A847A]" />
                        <span className="truncate">{ev.place}</span>
                      </p>

                      <div className="mt-3.5 flex items-center gap-2.5">
                        <div className="flex -space-x-2">
                          {avatarLetters.map((letter, idx) => (
                            <span
                              key={`${ev.id}-av-${idx}`}
                              className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#171612] text-[10px] font-semibold text-[#F4EB7A]"
                            >
                              {letter}
                            </span>
                          ))}
                        </div>
                        <p className="truncate text-xs font-medium text-[#57534E]">
                          {totalGoing > 0 ? (
                            <>
                              <strong className="text-[#171612]">{totalGoing} going</strong>
                              {ev.soloCount > 0 ? ` · ${ev.soloCount} solo` : ''}
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#6B665E]">
                              <Sparkles className="h-3 w-3" />
                              Solo-friendly crew
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#171612]/10 pt-3">
                        <button
                          type="button"
                          disabled={pulseBusyId === ev.id}
                          onClick={() => onTogglePulse(ev.id)}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors disabled:opacity-50 ${
                            isMyPulse
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-[#171612]/15 bg-[#FAF9F5] text-[#171612] hover:border-[#171612]'
                          }`}
                        >
                          {isMyPulse ? (
                            <>
                              <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                              Going
                            </>
                          ) : (
                            <>
                              <Hand className="h-3.5 w-3.5" />
                              I&apos;m going
                            </>
                          )}
                        </button>

                        {ev.hostedEventSlug ? (
                          <Link
                            href={`/e/${ev.hostedEventSlug}`}
                            className="inline-flex h-8 items-center gap-1 rounded-full bg-[#F4EB7A] px-3 text-xs font-semibold text-[#171612] transition-colors hover:bg-[#EBE063]"
                          >
                            {ev.isFull ? 'Waitlist' : 'RSVP'}
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onFocusOnMap(ev.id)}
                            className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-[#171612] transition-colors hover:bg-[#FAF9F5]"
                          >
                            See on map
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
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
            <h2 className="max-w-xl text-2xl font-semibold leading-[1.12] tracking-[-0.03em] text-[#171612] sm:text-4xl">
              Joining an outdoor crew and hosting your own has never been easier.
            </h2>
            <p className="shrink-0 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#6B684E]">
              [ How it works ]
            </p>
          </div>

          {/* Asymmetric 3-column bento matching reference rhythm */}
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Row 1: [01] and [02] */}
            <div className="flex min-h-[220px] flex-col justify-between rounded-xl border border-[#171612]/12 bg-white p-6">
              <div>
                <p className="font-mono text-xs text-[#6B684E]">{BENTO_STEPS[0].num}</p>
                <h3 className="mt-1.5 text-xl font-medium tracking-[-0.02em] text-[#171612]">
                  {BENTO_STEPS[0].title}
                </h3>
              </div>
              <p className="mt-8 text-xs leading-relaxed text-[#57534E] sm:text-sm">
                {BENTO_STEPS[0].body}
              </p>
            </div>

            <div className="flex min-h-[220px] flex-col justify-between rounded-xl border border-[#171612]/12 bg-white p-6">
              <div>
                <p className="font-mono text-xs text-[#6B684E]">{BENTO_STEPS[1].num}</p>
                <h3 className="mt-1.5 text-xl font-medium tracking-[-0.02em] text-[#171612]">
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
            <div className="flex min-h-[220px] flex-col justify-between rounded-xl border border-[#171612]/12 bg-white p-6">
              <div>
                <p className="font-mono text-xs text-[#6B684E]">{BENTO_STEPS[2].num}</p>
                <h3 className="mt-1.5 text-xl font-medium tracking-[-0.02em] text-[#171612]">
                  {BENTO_STEPS[2].title}
                </h3>
              </div>
              <p className="mt-8 text-xs leading-relaxed text-[#57534E] sm:text-sm">
                {BENTO_STEPS[2].body}
              </p>
            </div>

            <div className="group relative min-h-[250px] overflow-hidden rounded-xl bg-[#171612] sm:min-h-[220px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/brand/bento-sea-pilates.jpg"
                alt="Outdoor beachfront mat Pilates and social fitness session in Bali"
                className="absolute inset-0 h-full w-full object-cover object-[50%_58%] transition-transform duration-500 group-hover:scale-[1.03]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#171612]/65 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2">
                <Link
                  href="/host/new"
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-[#F4EB7A] px-4 text-xs font-semibold text-[#171612] shadow-md transition-colors hover:bg-[#EBE063]"
                >
                  Host a session
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/host"
                  className="inline-flex h-9 items-center rounded-full border border-white/30 bg-[#171612]/55 px-3.5 text-xs font-medium text-white backdrop-blur-xs transition-colors hover:border-[#F4EB7A] hover:text-[#F4EB7A]"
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
