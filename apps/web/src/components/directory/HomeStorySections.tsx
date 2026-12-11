'use client'

import Link from 'next/link'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Coffee,
  Compass,
  Hand,
  MapPin,
  Plus,
  Sparkles,
  Sun,
} from 'lucide-react'
import { formatSgd } from '@/lib/hosted-events'
import { getActivityShortLabel, getEventTimeInfo, type LiveMapEvent } from '@/lib/live-map'
import { isPosterCover } from '@/lib/poster-studio'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'

interface HomeStorySectionsProps {
  featuredEvents: LiveMapEvent[]
  nowMs: number
  myPulses: Record<string, { goingSolo: boolean } | boolean>
  pulseBusyId: string | null
  onTogglePulse: (eventId: string) => void
  onFocusOnMap: (eventId: string) => void
}

const TIMELINE_STEPS = [
  {
    eyebrow: 'THE NIGHT BEFORE',
    icon: Compass,
    lead: 'Spot a session on the live map',
    body: 'and tap "I’m going solo" in 10 seconds — no app download, no subscription.',
  },
  {
    eyebrow: '6:50 AM',
    icon: Sun,
    lead: 'Check the live weather beacon',
    body: '(Dry & On, Sheltered, or Delayed 15m) before stepping out into Singapore rain.',
  },
  {
    eyebrow: '7:00 AM',
    icon: MapPin,
    lead: 'Walk up to the meeting pin',
    body: 'and move with an independent local crew — easy 5K, padel rally, or outdoor mat Pilates.',
  },
  {
    eyebrow: '8:15 AM',
    icon: Coffee,
    lead: 'Grab iced kopi after',
    body: 'with the other people who showed up solo too. Real community, same time next week.',
  },
] as const

export function HomeStorySections({
  featuredEvents,
  nowMs,
  myPulses,
  pulseBusyId,
  onTogglePulse,
  onFocusOnMap,
}: HomeStorySectionsProps) {
  const cards = featuredEvents.slice(0, 10)

  return (
    <div className="space-y-16 py-14 sm:space-y-24 sm:py-20">
      {/* SECTION 3: Nomadtable-style Swipeable "Join sessions happening soon" */}
      {cards.length > 0 && (
        <section className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#78736A]">
              Live across Singapore
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-4xl">
              Join sessions happening soon
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#524E47] sm:text-base">
              Real sessions hosted by independent crews. Tap in straight from your browser — no app
              required.
            </p>
          </div>

          <div className="no-scrollbar mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 pt-1">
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
                  className="flex w-[276px] shrink-0 snap-start flex-col overflow-hidden rounded-3xl border border-[#0A0A0A]/10 bg-white shadow-[0_8px_28px_rgba(18,16,14,0.05)] transition-transform duration-200 hover:-translate-y-0.5 sm:w-[300px]"
                >
                  {/* Cover photo or Poster Studio art */}
                  <button
                    type="button"
                    onClick={() => onFocusOnMap(ev.id)}
                    className="group relative aspect-[16/10] w-full overflow-hidden bg-[#F2EFE9] text-left"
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
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />

                        <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur ${
                              info.isLivePulse
                                ? 'bg-[#0A0A0A]/90 text-white'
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

                  {/* Body */}
                  <div className="flex flex-1 flex-col p-4">
                    <p className="truncate font-mono text-[10px] font-semibold uppercase tracking-wider text-[#78736A]">
                      {ev.clubName}
                    </p>
                    <h3 className="mt-1 line-clamp-1 text-base font-semibold tracking-tight text-[#0A0A0A]">
                      {ev.title}
                    </h3>
                    <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-[#524E47]">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#78736A]" />
                      <span className="truncate">{ev.place}</span>
                    </p>

                    {/* Nomadtable-style stacked attendee initials */}
                    <div className="mt-3.5 flex items-center gap-2.5">
                      <div className="flex -space-x-2">
                        {avatarLetters.map((letter, idx) => (
                          <span
                            key={`${ev.id}-av-${idx}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#0A0A0A] text-[10px] font-bold text-white"
                          >
                            {letter}
                          </span>
                        ))}
                      </div>
                      <p className="truncate text-xs font-medium text-[#4A4742]">
                        {totalGoing > 0 ? (
                          <>
                            <strong className="text-[#0A0A0A]">{totalGoing} going</strong>
                            {ev.soloCount > 0 ? ` · ${ev.soloCount} solo` : ''}
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#524E47]">
                            <Sparkles className="h-3 w-3" />
                            Solo-friendly crew
                          </span>
                        )}
                      </p>
                    </div>

                    {/* Actions */}
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#0A0A0A]/10 pt-3">
                      <button
                        type="button"
                        disabled={pulseBusyId === ev.id}
                        onClick={() => onTogglePulse(ev.id)}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                          isMyPulse
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-[#0A0A0A]/15 bg-[#FAF9F6] text-[#0A0A0A] hover:border-[#0A0A0A]'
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
                          className="inline-flex h-9 items-center gap-1 rounded-full bg-[#0A0A0A] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#262626]"
                        >
                          {ev.isFull ? 'Waitlist' : 'RSVP'}
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onFocusOnMap(ev.id)}
                          className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#F2EFE9]"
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

          <div className="mt-5 text-center">
            <Link
              href="/this-week"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A4742] underline underline-offset-4 transition-colors hover:text-[#0A0A0A]"
            >
              View full 7-day Singapore schedule
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      )}

      {/* SECTION 4: Nomadtable-style Vertical Human Timeline */}
      <section className="mx-auto w-full max-w-2xl px-4 sm:px-6">
        <div className="text-center">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#78736A]">
            Made for showing up solo
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-4xl">
            Here&apos;s what your morning could look like
          </h2>
        </div>

        <ol className="relative mt-10 space-y-7 sm:mt-12 sm:space-y-8">
          <span
            aria-hidden="true"
            className="absolute bottom-6 left-6 top-6 w-px bg-[#0A0A0A]/12"
          />
          {TIMELINE_STEPS.map((step) => {
            const Icon = step.icon
            return (
              <li key={step.eyebrow} className="relative flex items-start gap-4 sm:gap-5">
                <span className="relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#0A0A0A]/10 bg-white text-[#0A0A0A] shadow-[0_4px_14px_rgba(18,16,14,0.06)]">
                  <Icon className="h-5 w-5" />
                </span>
                <div className="pt-0.5">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#78736A]">
                    {step.eyebrow}
                  </p>
                  <p className="mt-1 text-base leading-relaxed text-[#4A4742] sm:text-[17px]">
                    <strong className="font-semibold text-[#0A0A0A]">{step.lead}</strong>{' '}
                    {step.body}
                  </p>
                </div>
              </li>
            )
          })}
        </ol>
      </section>

      {/* SECTION 5: Compact Host Utility Banner */}
      <section className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-[28px] bg-[#0A0A0A] px-6 py-10 text-white shadow-[0_24px_60px_rgba(10,10,10,0.16)] sm:px-10 sm:py-12">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">
                For run clubs, racquet mixers &amp; outdoor Pilates
              </p>
              <h2 className="mt-2.5 text-2xl font-semibold tracking-[-0.03em] text-white sm:text-3xl">
                Hosting a session? Put it on the map in 60 seconds.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/75">
                Get a Luma-style RSVP page with 1-tap Singapore liability waivers, PayNow &amp; Card
                checkout, auto-waitlist backfill, live rain beacons, and your own{' '}
                <span className="font-mono text-white">/h/</span> link-in-bio calendar.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <Link
                href="/host/new"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[#0A0A0A] transition-colors hover:bg-[#F2EFE9]"
              >
                <Plus className="h-4 w-4" />
                Design an event
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/host"
                className="inline-flex h-12 items-center gap-1.5 rounded-full border border-white/25 px-5 text-sm font-semibold text-white transition-colors hover:border-white"
              >
                Host workspace
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
