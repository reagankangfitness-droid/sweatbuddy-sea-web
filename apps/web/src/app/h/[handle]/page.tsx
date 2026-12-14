import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  MapPin,
  Sparkles,
} from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getCategoryLabel } from '@/lib/directory-constants'
import { computeCapacityStats, formatSgEventDateTime, formatSgd } from '@/lib/hosted-events'
import { getHostTrustSummary } from '@/lib/host-trust'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import { CopyHostCalendarButton } from '@/components/account/CopyHostCalendarButton'
import {
  HostSocialLinks,
  HostTrustMetricsBar,
  VerifiedHostBadge,
} from '@/components/trust/VerifiedHostBadge'
import { SafetyReportButton } from '@/components/trust/SafetyReportButton'
import { JsonLd } from '@/components/seo/JsonLd'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: Promise<{ handle: string }>
}

async function getHostByHandle(handle: string) {
  const normalized = handle.trim().toLowerCase()
  if (!normalized) return null

  return prisma.host.findUnique({
    where: { handle: normalized },
    include: {
      events: {
        where: { status: 'PUBLISHED' },
        orderBy: { startsAt: 'asc' },
        include: {
          rsvps: {
            select: { status: true, expiresAt: true },
          },
        },
      },
    },
  })
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { handle } = await params
  const host = await getHostByHandle(handle)
  if (!host) return { title: 'Host not found' }
  const displayName = host.clubName || host.name || `@${host.handle}`
  return {
    title: displayName,
    description:
      host.bio ||
      `Upcoming fitness sessions hosted by ${displayName}. 1-tap RSVP, liability waivers, and QR passes on SweatBuddies.`,
    alternates: {
      canonical: `/h/${host.handle}`,
    },
  }
}

export default async function PublicHostCalendarPage({ params }: PageProps) {
  const { handle } = await params
  const host = await getHostByHandle(handle)

  if (!host || !host.handle) {
    notFound()
  }

  const now = new Date()
  const cutoff = new Date(now.getTime() - 2 * 60 * 60 * 1000)
  const upcomingEvents = host.events.filter((e) => e.startsAt >= cutoff)
  const pastEvents = host.events.filter((e) => e.startsAt < cutoff).reverse()

  const displayName = host.clubName || host.name || `@${host.handle}`
  const initials = displayName.trim().slice(0, 2).toUpperCase() || 'SB'
  const hostTrust = await getHostTrustSummary(host.id).catch(() => null)

  const hostJsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: displayName,
    url: `https://www.sweatbuddies.co/h/${host.handle}`,
    ...(host.bio ? { description: host.bio } : {}),
    ...(host.instagram || host.stravaUrl
      ? {
          sameAs: [
            ...(host.instagram
              ? [`https://www.instagram.com/${host.instagram.replace(/^@/, '')}/`]
              : []),
            ...(host.stravaUrl ? [host.stravaUrl] : []),
          ],
        }
      : {}),
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0A0A0A]">
      <JsonLd data={hostJsonLd} />
      <SiteHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-24 pt-7 sm:px-6 lg:px-8 lg:pt-12">
        <div className="mb-7 flex items-center justify-between gap-4">
          <Link
            href="/map"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#525252] transition-colors hover:text-[#0A0A0A]"
          >
            <ArrowLeft className="h-4 w-4" />
            Live map
          </Link>
          <CopyHostCalendarButton handle={host.handle} />
        </div>

        {/* Luma-Style Public Host Header */}
        <div className="rounded-3xl border border-black/10 bg-[#F6F6F5]/65 p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#0A0A0A] text-xl font-bold tracking-tight text-white">
                {initials}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-[11px] font-semibold text-[#737373]">
                    /h/{host.handle}
                  </p>
                  <VerifiedHostBadge trust={hostTrust} size="md" />
                </div>
                <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-3xl">
                  {displayName}
                </h1>
                {host.name && host.clubName && host.name !== host.clubName && (
                  <p className="mt-0.5 text-xs text-[#525252]">Hosted by {host.name}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {host.homeArea && (
                <span className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-medium text-[#404040]">
                  <MapPin className="h-3.5 w-3.5 text-[#737373]" />
                  {host.homeArea}
                </span>
              )}
              <HostSocialLinks instagram={host.instagram} stravaUrl={host.stravaUrl} />
            </div>
          </div>

          {host.bio && (
            <p className="mt-5 max-w-2xl text-sm leading-relaxed text-[#262626]">{host.bio}</p>
          )}

          <HostTrustMetricsBar trust={hostTrust} />

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-4">
            <div className="flex flex-wrap items-center gap-4 font-mono text-xs text-[#525252]">
              <span>
                <strong className="text-[#0A0A0A]">{upcomingEvents.length}</strong> upcoming
              </span>
              <span>·</span>
              <span>
                <strong className="text-[#0A0A0A]">{host.events.length}</strong> sessions hosted on
                SweatBuddies
              </span>
            </div>
            <SafetyReportButton hostId={host.id} targetLabel={displayName} />
          </div>
        </div>

        {/* Upcoming Sessions */}
        <section className="mt-10">
          <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#737373]">
            Upcoming sessions ({upcomingEvents.length})
          </h2>

          {upcomingEvents.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-black/15 bg-[#F6F6F5]/50 px-6 py-12 text-center">
              <p className="text-sm font-semibold text-[#0A0A0A]">
                No upcoming sessions posted yet
              </p>
              <p className="mt-1 text-xs text-[#525252]">
                Check back soon or browse what&apos;s happening live today.
              </p>
              <Link
                href="/"
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 text-xs font-semibold text-white hover:bg-[#262626]"
              >
                Explore Live Map
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {upcomingEvents.map((event) => {
                const { dateLabel, timeLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
                const confirmedCount = event.rsvps.filter((r) => r.status === 'CONFIRMED').length
                const pendingCount = event.rsvps.filter(
                  (r) =>
                    (r.status === 'PENDING_PAYMENT' || r.status === 'OFFERED') &&
                    r.expiresAt &&
                    r.expiresAt > now,
                ).length
                const { spotsLeft, isFull } = computeCapacityStats(
                  event.capacity,
                  confirmedCount + pendingCount,
                )

                return (
                  <Link
                    key={event.id}
                    href={`/e/${event.slug}`}
                    className="group flex flex-col gap-4 rounded-2xl border border-black/10 bg-white p-4 transition-all hover:border-[#0A0A0A] sm:flex-row sm:items-center sm:justify-between sm:p-5"
                  >
                    <div className="flex min-w-0 items-start gap-4">
                      <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-black/10 bg-[#F6F6F5]">
                        <EventCoverVisual
                          coverImage={event.coverImage}
                          title={event.title}
                          category={event.category}
                          size="thumb"
                          className="transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-[#0A0A0A] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white">
                            {getCategoryLabel(event.category)}
                          </span>
                          <span className="rounded-full bg-[#F6F6F5] px-2.5 py-0.5 text-xs font-semibold text-[#0A0A0A]">
                            {formatSgd(event.priceCents)}
                          </span>
                          {event.soloFriendly && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F6F6F5] px-2 py-0.5 text-[10px] font-semibold text-[#404040]">
                              <Sparkles className="h-2.5 w-2.5" />
                              Solo-friendly
                            </span>
                          )}
                        </div>

                        <h3 className="mt-2 text-lg font-semibold tracking-[-0.02em] text-[#0A0A0A] group-hover:underline group-hover:underline-offset-4">
                          {event.title}
                        </h3>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#525252]">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-[#737373]" />
                            {dateLabel} · {timeLabel}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-[#737373]" />
                            {event.locationName}
                          </span>
                        </div>

                        {(event.paceOrLevel || event.sweatTags.length > 0) && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {event.paceOrLevel && (
                              <span className="rounded-full border border-black/10 px-2 py-0.5 text-[11px] font-medium text-[#404040]">
                                ⚡ {event.paceOrLevel}
                              </span>
                            )}
                            {event.sweatTags.slice(0, 3).map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full border border-black/10 px-2 py-0.5 text-[11px] text-[#525252]"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
                      <span className="font-mono text-xs text-[#525252]">
                        {isFull
                          ? 'Waitlist open'
                          : spotsLeft !== null
                            ? `${spotsLeft} spots left`
                            : `${confirmedCount} going`}
                      </span>
                      <span className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 text-xs font-semibold text-white transition-colors group-hover:bg-[#262626]">
                        {isFull ? 'Join waitlist' : 'RSVP'}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </section>

        {/* Past Sessions Archive */}
        {pastEvents.length > 0 && (
          <section className="mt-12 border-t border-black/10 pt-8">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#737373]">
              Past sessions ({pastEvents.length})
            </h2>
            <div className="mt-3 divide-y divide-black/10 rounded-2xl border border-black/10 bg-white">
              {pastEvents.slice(0, 12).map((event) => {
                const { dateLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
                return (
                  <Link
                    key={event.id}
                    href={`/e/${event.slug}`}
                    className="flex items-center justify-between gap-4 px-4 py-3 text-sm transition-colors hover:bg-[#F6F6F5]/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#0A0A0A]">{event.title}</p>
                      <p className="text-xs text-[#737373]">
                        {dateLabel} · {event.locationName}
                      </p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[#737373]" />
                  </Link>
                )
              })}
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
