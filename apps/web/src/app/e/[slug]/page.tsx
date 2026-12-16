import { sessionClubReturn } from '@/lib/club-navigation'
import { discoveryPath, parseDiscovery } from '@/lib/explore-directory'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowUpRight, CalendarDays, CloudRain, MapPin } from 'lucide-react'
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
import { GuestHeader } from '@/components/events/GuestHeader'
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
  searchParams: Promise<{ checkout?: string; from?: string; back?: string }>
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

  const beaconMeta = event.latestBeacon
    ? event.latestBeacon.status === 'ON_DRY'
      ? {
          label: 'Session going ahead',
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
            label: 'Delayed by 15 minutes',
            tone: 'border-amber-500/35 bg-amber-50 text-amber-950',
            dot: 'bg-amber-500',
          }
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
      availability: event.isFull ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
    },
  }

  const hostHref = event.hostHandle
    ? `/h/${event.hostHandle}`
    : event.communitySlug
      ? `/communities/${event.communitySlug}`
      : null
  const cancelled = event.status === 'CANCELLED'
  const closed = cancelled || hasHostedEventEnded(event)

  const clubBack = query.from === 'club' && event.listedOnMap
    ? sessionClubReturn(event.communitySlug, query.back)
    : null
  let backHref = '/map'
  let backLabel = 'Explore'
  if (clubBack) {
    backHref = clubBack
    backLabel = 'Club'
  } else if (query.from === 'saved') {
    backHref = query.back === '/saved?view=upcoming' ? query.back : '/saved'
    backLabel = 'Saved'
  } else if (query.from === 'profile' && event.hostHandle) {
    backHref = `/h/${event.hostHandle}${closed ? '?view=past' : ''}`
    backLabel = 'Profile'
  } else if (
    query.from === 'explore' &&
    typeof query.back === 'string' &&
    query.back.startsWith('/map?')
  ) {
    backHref = discoveryPath(parseDiscovery(query.back.slice(4)))
  }
  const attendees = event.recentAttendees.slice(0, 4)
  const extraGuests = Math.max(0, event.confirmedCount - attendees.length)
  const initials = ['bg-[#F4EB7A]', 'bg-[#DBE3CF]', 'bg-[#EED3BD]', 'bg-[#DDD9F1]']

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#0A0A0A]">
      <JsonLd data={eventJsonLd} />
      <GuestHeader
        backHref={backHref}
        backLabel={backLabel}
        shareSession={{ slug: event.slug, title: event.title }}
      />
      <main
        className={`mx-auto w-full max-w-[640px] px-[5%] pt-5 [overflow-wrap:anywhere] sm:px-6 sm:pt-8 lg:max-w-[1120px] lg:px-10 lg:pb-16 lg:pt-12 ${closed ? 'pb-10' : 'pb-[calc(120px+env(safe-area-inset-bottom))]'}`}
      >
        {query.checkout === 'cancelled' && !closed && (
          <p
            role="status"
            className="mb-5 rounded-2xl border border-black/10 bg-white px-4 py-3 text-sm"
          >
            Checkout cancelled. You haven’t been charged. You can try again while spots are
            available.
          </p>
        )}
        {beaconMeta && event.latestBeacon && !closed && (
          <div
            className={`mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border px-4 py-3 text-sm ${beaconMeta.tone}`}
          >
            <span className={`size-2 shrink-0 rounded-full ${beaconMeta.dot}`} aria-hidden />
            <strong className="font-semibold">{beaconMeta.label}</strong>
            {event.latestBeacon.note && <span>{event.latestBeacon.note}</span>}
            <span className="text-xs opacity-80">From {event.latestBeacon.reportedBy}</span>
          </div>
        )}

        <div className="grid items-start gap-y-5 sm:gap-y-6 lg:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)] lg:gap-x-12">
          <div className="contents lg:block">
            <div
              className={`order-1 overflow-hidden rounded-3xl bg-black/5 lg:aspect-square ${isPoster ? 'aspect-square' : 'aspect-[1.75/1]'}`}
            >
              <EventCoverVisual
                coverImage={event.coverImage}
                title={event.title}
                category={event.category}
                subtitle={event.locationName}
                size="poster"
                dateLabel={`${dateLabel} · ${timeLabel}`}
                badgeLabel={formatSgd(event.priceCents)}
              />
            </div>
            <div className="order-3 min-w-0 lg:mt-5">
              {event.confirmedCount > 0 && !cancelled && (
                <div className="flex flex-wrap items-center gap-3">
                  {attendees.length > 0 && (
                    <div className="flex -space-x-2.5" aria-hidden>
                      {attendees.map((guest, i) => (
                        <span
                          key={i}
                          title={guest.firstName}
                          className={`inline-flex size-9 items-center justify-center rounded-full border-2 border-[#FAF9F6] text-[13px] font-semibold ${initials[i]}`}
                        >
                          {guest.firstName.charAt(0).toUpperCase()}
                        </span>
                      ))}
                      {extraGuests > 0 && (
                        <span className="inline-flex h-9 min-w-9 items-center justify-center rounded-full border-2 border-[#FAF9F6] bg-[#22231E] px-1.5 text-[11px] font-medium text-white">
                          +{extraGuests}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="min-w-0 flex-1 text-[14px] leading-snug">
                    <p className="font-semibold">
                      {event.confirmedCount} {closed ? 'signed up' : 'going'}
                      {event.soloCount > 0 && !closed && (
                        <span className="font-normal text-[#585953]">
                          {' '}
                          · {event.soloCount} solo
                        </span>
                      )}
                    </p>
                    {attendees.length > 0 && (
                      <p className="mt-0.5 text-[13px] text-[#585953]">
                        {attendees.map((g) => g.firstName).join(', ')}
                        {extraGuests > 0 ? ' and others' : ''}
                      </p>
                    )}
                  </div>
                </div>
              )}
              {event.hostTrust && (
                <div className="mt-4">
                  <HostSocialLinks
                    instagram={event.hostTrust.instagram}
                    stravaUrl={event.hostTrust.stravaUrl}
                    compact
                  />
                  <HostTrustMetricsBar trust={event.hostTrust} />
                </div>
              )}
            </div>
          </div>

          <div className="contents lg:block">
            <section aria-labelledby="session-title" className="order-2 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 text-sm font-medium text-[#585953]">
                <span>{getCategoryLabel(event.category)}</span>
                {event.paceOrLevel && (
                  <>
                    <span aria-hidden>·</span>
                    <span>{event.paceOrLevel}</span>
                  </>
                )}
              </div>
              <h1
                id="session-title"
                className="mt-2 text-balance text-[clamp(32px,9vw,42px)] font-semibold leading-[1.02] tracking-[-0.055em] lg:text-[clamp(45px,4vw,54px)]"
              >
                {event.title}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] text-[#555750] lg:mt-4">
                <span>
                  Hosted by{' '}
                  {hostHref ? (
                    <Link
                      className="font-semibold text-[#151610] underline decoration-black/35 underline-offset-4 hover:decoration-black"
                      href={hostHref}
                    >
                      {event.hostName}
                    </Link>
                  ) : (
                    <span className="font-semibold text-[#151610]">{event.hostName}</span>
                  )}
                </span>
                {event.hostTrust?.isVerified && <VerifiedHostBadge trust={event.hostTrust} />}
              </div>
              <dl className="mt-5 grid gap-4 border-t border-black/10 pt-5 lg:mt-6 lg:gap-5 lg:pt-6">
                <div className="flex items-start gap-3.5">
                  <dt className="pt-0.5">
                    <CalendarDays className="size-5" aria-hidden />
                    <span className="sr-only">Date and time</span>
                  </dt>
                  <dd className="min-w-0 text-[16px] leading-snug lg:text-[17px]">
                    <time dateTime={event.startsAt} className="font-semibold tracking-[-0.015em]">
                      {dateLabel}
                    </time>
                    <p className="mt-0.5 text-[14px] text-[#595A54] lg:text-[15px]">{timeLabel}</p>
                  </dd>
                </div>
                <div className="flex items-start gap-3.5">
                  <dt className="pt-0.5">
                    <MapPin className="size-5" aria-hidden />
                    <span className="sr-only">Meeting spot</span>
                  </dt>
                  <dd className="min-w-0">
                    <p className="text-[16px] font-semibold leading-snug tracking-[-0.015em] lg:text-[17px]">
                      {event.locationName}
                    </p>
                    <div className="mt-0.5 flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-[#595A54] lg:text-[15px]">
                      <a
                        className="inline-flex items-center gap-1 underline decoration-black/30 underline-offset-4 hover:text-black"
                        href={mapsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open in Google Maps
                        <ArrowUpRight className="size-3.5" aria-hidden />
                      </a>
                      {event.routeUrl && (
                        <a
                          className="inline-flex items-center gap-1 underline decoration-black/30 underline-offset-4 hover:text-black"
                          href={event.routeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          View route
                          <ArrowUpRight className="size-3.5" aria-hidden />
                        </a>
                      )}
                    </div>
                  </dd>
                </div>
              </dl>
              {closed ? (
                <div className="mt-5 rounded-2xl border border-black/10 bg-white p-5">
                  <p className="text-lg font-semibold tracking-tight">
                    {cancelled ? 'This session was cancelled' : 'This session has ended'}
                  </p>
                  <Link
                    href="/map"
                    className="mt-2 inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4"
                  >
                    Find another session
                    <ArrowUpRight className="size-4" aria-hidden />
                  </Link>
                </div>
              ) : (
                <EventRsvpForm
                  slug={event.slug}
                  title={event.title}
                  dateLabel={dateLabel}
                  timeLabel={timeLabel}
                  coverImage={event.coverImage}
                  category={event.category}
                  priceCents={event.priceCents}
                  waiverText={event.waiverText}
                  spotsLeft={event.spotsLeft}
                  isFull={event.isFull}
                  waitlistCount={event.waitlistCount}
                  isCancelled={cancelled}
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
            </section>
            <div className="order-4 min-w-0 border-t border-black/10 pt-5 lg:mt-6 lg:pt-6">
              {(event.description ||
                event.sweatTags.length > 0 ||
                event.soloFriendly ||
                event.wetWeatherPlan) && (
                <section aria-labelledby="about-title" className="mb-5">
                  <h2 id="about-title" className="text-xl font-semibold tracking-[-0.035em]">
                    About this session
                  </h2>
                  {event.description && (
                    <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-[#40413D]">
                      {event.description}
                    </p>
                  )}
                  {(event.sweatTags.length > 0 || event.soloFriendly) && (
                    <ul className="mt-3 flex flex-wrap items-center gap-2">
                      {[...(event.soloFriendly ? ['Solo-friendly'] : []), ...event.sweatTags].map(
                        (tag, i) => (
                          <li
                            key={i}
                            className="rounded-full border border-black/15 px-3 py-1 text-[13px] font-medium text-[#40413D]"
                          >
                            {tag}
                          </li>
                        ),
                      )}
                    </ul>
                  )}
                  {event.wetWeatherPlan && (
                    <div className="mt-4 flex items-start gap-2.5 text-sm leading-relaxed text-[#585953]">
                      <CloudRain className="mt-0.5 size-[18px] shrink-0" aria-hidden />
                      <p>
                        <strong className="font-semibold text-[#22231E]">Rain plan</strong> ·{' '}
                        {event.wetWeatherPlan}
                      </p>
                    </div>
                  )}
                </section>
              )}
              <SafetyReportButton
                hostedEventId={event.id}
                hostId={event.hostId}
                targetLabel={event.title}
                defaultEmail={currentAccount?.email ?? ''}
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
