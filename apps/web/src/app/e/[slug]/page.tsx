import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Clock,
  CloudRain,
  MapPin,
  Route,
  Sparkles,
  Users,
} from 'lucide-react'
import { getCategoryLabel } from '@/lib/directory-constants'
import { getCurrentHost } from '@/lib/host-auth'
import {
  formatSgEventDateTime,
  formatSgd,
  getAppBaseUrl,
  getPublicHostedEventBySlug,
} from '@/lib/hosted-events'
import { reconcileAndBackfillEvent } from '@/lib/hosted-event-waitlist'
import { isPosterCover } from '@/lib/poster-studio'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import { EventRsvpForm } from '@/components/events/EventRsvpForm'
import {
  HostSocialLinks,
  HostTrustMetricsBar,
  VerifiedHostBadge,
} from '@/components/trust/VerifiedHostBadge'
import { SafetyReportButton } from '@/components/trust/SafetyReportButton'
import { JsonLd } from '@/components/seo/JsonLd'
import { hasHostedEventEnded } from '@/lib/hosted-event-time'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ checkout?: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const event = await getPublicHostedEventBySlug(slug)
  if (!event) return { title: 'Event not found' }
  const { dateLabel, timeLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
  const title = `${event.title} — ${dateLabel}`
  const description = `${dateLabel}, ${timeLabel} · ${event.locationName} · ${formatSgd(event.priceCents)}. RSVP with instant QR ticket on SweatBuddies.`
  const ogImageUrl = `${getAppBaseUrl()}/api/events/${event.slug}/og`

  return {
    title,
    description,
    alternates: {
      canonical: `/e/${event.slug}`,
    },
    openGraph: {
      title,
      description,
      type: 'website',
      url: `${getAppBaseUrl()}/e/${event.slug}`,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: event.title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImageUrl],
    },
  }
}

export default async function PublicHostedEventPage({ params, searchParams }: PageProps) {
  const [{ slug }, query, currentAccount] = await Promise.all([
    params,
    searchParams,
    getCurrentHost().catch(() => null),
  ])
  let event = await getPublicHostedEventBySlug(slug)

  if (!event) {
    notFound()
  }

  // If a hold/offer expired while guests are waiting (flat or per-group), cascade FIFO promotion before rendering
  const hasGroupReconcileNeed = event.groupBuckets.some(
    (b) => b.waitlistCount > 0 && (b.spotsLeft === null || b.spotsLeft > 0),
  )
  if (
    !hasHostedEventEnded(event) &&
    event.waitlistCount > 0 &&
    ((event.spotsLeft !== null && event.spotsLeft > 0) || hasGroupReconcileNeed)
  ) {
    await reconcileAndBackfillEvent(event.id, getAppBaseUrl())
    event = (await getPublicHostedEventBySlug(slug)) ?? event
  }

  const { dateLabel, timeLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
  const isPoster = isPosterCover(event.coverImage)
  const mapsHref =
    event.locationUrl ||
    (event.latitude !== null && event.longitude !== null
      ? `https://maps.google.com/?q=${event.latitude},${event.longitude}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${event.locationName} Singapore`)}`)

  const capacityLabel =
    event.capacity === null
      ? `${event.confirmedCount} going · Open spots`
      : event.isFull
        ? event.waitlistCount > 0
          ? `Full (${event.capacity}/${event.capacity}) · ${event.waitlistCount} on waitlist`
          : `Full (${event.capacity}/${event.capacity}) · Waitlist open`
        : `${event.spotsLeft} of ${event.capacity} spots left`

  const beaconMeta = event.latestBeacon
    ? event.latestBeacon.status === 'ON_DRY'
      ? {
          label: 'Dry & On',
          tone: 'border-emerald-500/30 bg-emerald-50 text-emerald-950',
          dot: 'bg-emerald-500',
        }
      : event.latestBeacon.status === 'SHELTERED'
        ? {
            label: 'Moved to sheltered backup',
            tone: 'border-amber-500/35 bg-amber-50 text-amber-950',
            dot: 'bg-amber-500',
          }
        : {
            label: 'Delayed 15 mins',
            tone: 'border-amber-500/35 bg-amber-50 text-amber-950',
            dot: 'bg-amber-500',
          }
    : null

  const attendeeNamesSummary =
    event.recentAttendees.length > 0
      ? (() => {
          const shown = event.recentAttendees.slice(0, 3).map((a) => a.firstName)
          const remaining = Math.max(0, event.confirmedCount - shown.length)
          return remaining > 0 ? `${shown.join(', ')} +${remaining} others` : shown.join(', ')
        })()
      : null

  const eventUrl = `${getAppBaseUrl()}/e/${event.slug}`
  const eventJsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'SportsEvent',
    name: event.title,
    description:
      event.description ||
      `${dateLabel}, ${timeLabel} at ${event.locationName}. RSVP on SweatBuddies.`,
    startDate: event.startsAt,
    ...(event.endsAt ? { endDate: event.endsAt } : {}),
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    eventStatus:
      event.status === 'CANCELLED'
        ? 'https://schema.org/EventCancelled'
        : 'https://schema.org/EventScheduled',
    url: eventUrl,
    image: [`${getAppBaseUrl()}/api/events/${event.slug}/og`],
    location: {
      '@type': 'Place',
      name: event.locationName,
      ...(event.latitude !== null && event.longitude !== null
        ? {
            geo: {
              '@type': 'GeoCoordinates',
              latitude: event.latitude,
              longitude: event.longitude,
            },
          }
        : {}),
    },
    organizer: {
      '@type': 'Organization',
      name: event.hostName || 'SweatBuddies Host',
      ...(event.hostHandle ? { url: `${getAppBaseUrl()}/h/${event.hostHandle}` } : {}),
    },
    offers: {
      '@type': 'Offer',
      url: eventUrl,
      price: (event.priceCents / 100).toFixed(2),
      priceCurrency: (event.currency || 'SGD').toUpperCase(),
      availability: event.isFull
        ? 'https://schema.org/SoldOut'
        : 'https://schema.org/InStock',
    },
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0A0A0A]">
      <JsonLd data={eventJsonLd} />
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 pt-6 sm:px-6 lg:px-8 lg:pt-10">
        <div className="mb-6 flex items-center justify-between gap-4">
          <Link
            href="/map"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#525252] transition-colors hover:text-[#0A0A0A]"
          >
            <ArrowLeft className="h-4 w-4" />
            Live map
          </Link>
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#737373]">
            {getCategoryLabel(event.category)}
          </span>
        </div>

        {query.checkout === 'cancelled' && (
          <div className="mb-6 rounded-2xl border border-black/15 bg-[#F6F6F5] px-4 py-3 text-sm text-[#404040]">
            Checkout was cancelled—no charge was made. You can reserve again below while spots last.
          </div>
        )}

        {beaconMeta && event.latestBeacon && (
          <div
            className={`mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm ${beaconMeta.tone}`}
          >
            <div className="flex items-center gap-2.5">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${beaconMeta.dot}`} />
              <span className="font-semibold">Live update: {beaconMeta.label}</span>
              {event.latestBeacon.note && (
                <span className="text-xs opacity-90">— {event.latestBeacon.note}</span>
              )}
            </div>
            <span className="font-mono text-[11px] opacity-75">
              {event.latestBeacon.reportedBy}
            </span>
          </div>
        )}

        {/* Luma-Style 2-Column Layout: Sticky Left Poster & Social Proof / Right Details & RSVP */}
        <div className="grid gap-8 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start lg:gap-12">
          {/* LEFT COLUMN: Poster, Host, Attendee Stack, Mini Location Card */}
          <div className="space-y-4 lg:sticky lg:top-24">
            <div className="relative aspect-square w-full overflow-hidden rounded-3xl border border-black/10 bg-[#F6F6F5] shadow-[0_14px_40px_rgba(10,10,10,0.08)]">
              <EventCoverVisual
                coverImage={event.coverImage}
                title={event.title}
                category={event.category}
                subtitle={event.locationName}
                dateLabel={`${dateLabel} · ${timeLabel}`}
                badgeLabel={formatSgd(event.priceCents)}
                size="poster"
              />
              {event.listedOnMap && !isPoster && (
                <span className="absolute left-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#0A0A0A] backdrop-blur">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  On Live Map
                </span>
              )}
            </div>

            {/* Hosted By + Verified Host Trust Proof */}
            <div className="rounded-2xl border border-black/10 bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                  Hosted by
                </p>
                <VerifiedHostBadge trust={event.hostTrust} size="sm" />
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0A0A0A] text-xs font-bold text-[#F4EB7A]">
                    {event.hostName.charAt(0).toUpperCase()}
                  </span>
                  {event.hostHandle ? (
                    <Link
                      href={`/h/${event.hostHandle}`}
                      className="truncate text-sm font-semibold text-[#0A0A0A] underline underline-offset-4"
                    >
                      {event.hostName}
                    </Link>
                  ) : event.communitySlug ? (
                    <Link
                      href={`/communities/${event.communitySlug}`}
                      className="truncate text-sm font-semibold text-[#0A0A0A] underline underline-offset-4"
                    >
                      {event.hostName}
                    </Link>
                  ) : (
                    <span className="truncate text-sm font-semibold text-[#0A0A0A]">
                      {event.hostName}
                    </span>
                  )}
                </div>
                {event.soloFriendly && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F6F6F5] px-2.5 py-1 text-[10px] font-semibold text-[#404040]">
                    <Sparkles className="h-3 w-3" />
                    Solo-friendly
                  </span>
                )}
              </div>

              {(event.hostTrust?.instagram || event.hostTrust?.stravaUrl) && (
                <div className="mt-3">
                  <HostSocialLinks
                    instagram={event.hostTrust.instagram}
                    stravaUrl={event.hostTrust.stravaUrl}
                    compact
                  />
                </div>
              )}

              <HostTrustMetricsBar trust={event.hostTrust} />
            </div>

            {/* Live Attendee Social Proof (Luma Signature) */}
            <div className="rounded-2xl border border-black/10 bg-[#F6F6F5]/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                  <Users className="h-3.5 w-3.5 text-[#0A0A0A]" />
                  {event.confirmedCount > 0 ? `${event.confirmedCount} Going` : 'Be the first to RSVP'}
                </p>
                {event.soloCount > 0 && (
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0A0A0A]">
                    {event.soloCount} going solo
                  </span>
                )}
              </div>

              {event.recentAttendees.length > 0 ? (
                <div className="mt-3">
                  <div className="flex -space-x-2">
                    {event.recentAttendees.slice(0, 6).map((attendee, idx) => (
                      <span
                        key={`${attendee.firstName}-${idx}`}
                        title={attendee.goingSolo ? `${attendee.firstName} (going solo)` : attendee.firstName}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#0A0A0A] text-[11px] font-semibold text-white"
                      >
                        {attendee.firstName.charAt(0).toUpperCase()}
                      </span>
                    ))}
                    {event.confirmedCount > 6 && (
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#E5E5E5] text-[10px] font-bold text-[#0A0A0A]">
                        +{event.confirmedCount - 6}
                      </span>
                    )}
                  </div>
                  {attendeeNamesSummary && (
                    <p className="mt-2 text-xs text-[#525252]">{attendeeNamesSummary}</p>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-xs text-[#525252]">
                  Confirmed guests get an instant QR ticket &amp; .ics calendar invite.
                </p>
              )}
            </div>

            {/* Meeting Spot Card */}
            <a
              href={mapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="group block rounded-2xl border border-black/10 bg-white p-4 transition-colors hover:border-[#0A0A0A]"
            >
              <div className="flex items-center justify-between font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#0A0A0A]" />
                  Meeting spot
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </div>
              <p className="mt-2 text-sm font-semibold text-[#0A0A0A]">{event.locationName}</p>
              <p className="mt-1 text-xs text-[#525252]">
                {event.latitude !== null && event.longitude !== null
                  ? `${event.latitude.toFixed(4)}°N, ${event.longitude.toFixed(4)}°E · Open in Google Maps`
                  : 'Open pin in Google Maps'}
              </p>
            </a>

            {/* Strava / Route Map Card (when provided by host) */}
            {event.routeUrl && (
              <a
                href={event.routeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group block rounded-2xl border border-black/10 bg-white p-4 transition-colors hover:border-[#0A0A0A]"
              >
                <div className="flex items-center justify-between font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                  <span className="inline-flex items-center gap-1.5">
                    <Route className="h-3.5 w-3.5 text-[#0A0A0A]" />
                    Route preview
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </div>
                <p className="mt-2 text-sm font-semibold text-[#0A0A0A]">
                  View Strava / GPX route map
                </p>
                <p className="mt-0.5 truncate text-xs text-[#525252]">{event.routeUrl}</p>
              </a>
            )}

            <div className="flex items-center justify-between px-1 pt-1">
              <SafetyReportButton
                hostedEventId={event.id}
                hostId={event.hostId}
                targetLabel={event.title}
                defaultEmail={currentAccount?.email ?? ''}
              />
            </div>
          </div>

          {/* RIGHT COLUMN: Title, Date/Time Capsule, Sweat Chips, RSVP Card, About */}
          <div className="space-y-6">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#0A0A0A] px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-white">
                  {getCategoryLabel(event.category)}
                </span>
                <span className="rounded-full bg-[#F6F6F5] px-3 py-1 text-xs font-semibold text-[#0A0A0A]">
                  {formatSgd(event.priceCents)}
                </span>
                <span className="rounded-full border border-black/10 px-3 py-1 font-mono text-[11px] text-[#525252]">
                  {capacityLabel}
                </span>
                {event.cancelCutoffHours && (
                  <span className="rounded-full border border-black/10 px-3 py-1 font-mono text-[11px] text-[#525252]">
                    {event.cancelCutoffHours}h cancel cutoff
                  </span>
                )}
              </div>

              <h1 className="mt-3.5 text-3xl font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-4xl">
                {event.title}
              </h1>

              {/* Compact Luma Date & Time Strip */}
              <div className="mt-5 flex flex-wrap items-center gap-4 rounded-2xl border border-black/10 bg-[#F6F6F5]/55 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-black/10 bg-white">
                    <Calendar className="h-4 w-4 text-[#0A0A0A]" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#0A0A0A]">{dateLabel}</p>
                    <p className="flex items-center gap-1 text-xs text-[#525252]">
                      <Clock className="h-3 w-3" />
                      {timeLabel}
                    </p>
                  </div>
                </div>
              </div>

              {/* Sweat Chips (Pace, Logistics, Wet-Weather) */}
              {(event.paceOrLevel || event.wetWeatherPlan || event.sweatTags.length > 0) && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {event.paceOrLevel && (
                    <span className="rounded-full bg-[#0A0A0A] px-3 py-1 text-xs font-semibold text-white">
                      ⚡ {event.paceOrLevel}
                    </span>
                  )}
                  {event.wetWeatherPlan && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-[#F6F6F5] px-3 py-1 text-xs font-medium text-[#262626]">
                      <CloudRain className="h-3.5 w-3.5 text-[#525252]" />
                      {event.wetWeatherPlan}
                    </span>
                  )}
                  {event.sweatTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-black/10 bg-white px-3 py-1 text-xs font-medium text-[#404040]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Registration / 1-Tap RSVP Card */}
            {hasHostedEventEnded(event) && event.status !== 'CANCELLED' ? (
              <div className="rounded-2xl border border-black/10 bg-[#F6F6F5] p-6 text-center">
                <p className="text-base font-semibold text-[#0A0A0A]">This session has ended</p>
                <p className="mt-1.5 text-sm text-[#525252]">
                  Registration is closed. Browse the live map for upcoming sessions.
                </p>
              </div>
            ) : (
              <EventRsvpForm
                slug={event.slug}
                priceCents={event.priceCents}
                waiverText={event.waiverText}
                isFull={event.isFull}
                waitlistCount={event.waitlistCount}
                isCancelled={event.status === 'CANCELLED'}
                groupBuckets={event.groupBuckets}
                requireEmergencyContact={event.requireEmergencyContact}
                cancelCutoffHours={event.cancelCutoffHours}
                defaultAttendee={
                  currentAccount
                    ? {
                        name: currentAccount.name,
                        email: currentAccount.email,
                        phone: currentAccount.phone,
                      }
                    : undefined
                }
              />
            )}

            {/* About Session */}
            {event.description && (
              <div className="border-t border-black/10 pt-6">
                <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#737373]">
                  About this session
                </h2>
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#262626]">
                  {event.description}
                </p>
              </div>
            )}
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  )
}
