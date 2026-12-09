import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Clock,
  MapPin,
  Users,
} from 'lucide-react'
import { getCategoryLabel } from '@/lib/directory-constants'
import {
  formatSgEventDateTime,
  formatSgd,
  getAppBaseUrl,
  getPublicHostedEventBySlug,
} from '@/lib/hosted-events'
import { reconcileAndBackfillEvent } from '@/lib/hosted-event-waitlist'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { EventRsvpForm } from '@/components/events/EventRsvpForm'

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
  return {
    title: `${event.title} — ${dateLabel}`,
    description: `${dateLabel}, ${timeLabel} · ${event.locationName} · ${formatSgd(event.priceCents)}. RSVP with instant QR ticket on SweatBuddies.`,
  }
}

export default async function PublicHostedEventPage({ params, searchParams }: PageProps) {
  const [{ slug }, query] = await Promise.all([params, searchParams])
  let event = await getPublicHostedEventBySlug(slug)

  if (!event) {
    notFound()
  }

  // If a hold/offer expired while guests are waiting, cascade FIFO promotion before rendering
  if (event.waitlistCount > 0 && event.spotsLeft !== null && event.spotsLeft > 0) {
    await reconcileAndBackfillEvent(event.id, getAppBaseUrl())
    event = (await getPublicHostedEventBySlug(slug)) ?? event
  }

  const { dateLabel, timeLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
  const mapsHref =
    event.locationUrl ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${event.locationName} Singapore`)}`

  const capacityLabel =
    event.capacity === null
      ? `${event.confirmedCount} going · Open spots`
      : event.isFull
        ? event.waitlistCount > 0
          ? `Full (${event.capacity}/${event.capacity}) · ${event.waitlistCount} on waitlist`
          : `Full (${event.capacity}/${event.capacity}) · Waitlist open`
        : `${event.spotsLeft} of ${event.capacity} spots left`

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 pt-6 sm:px-6 lg:px-8 lg:pt-10">
        <div className="mb-6 flex items-center justify-between gap-4">
          <Link
            href="/this-week"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#525252] transition-colors hover:text-[#0A0A0A]"
          >
            <ArrowLeft className="h-4 w-4" />
            This week in Singapore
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

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_390px] lg:items-start lg:gap-12">
          {/* Event Details */}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#0A0A0A] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-white">
                {getCategoryLabel(event.category)}
              </span>
              <span className="rounded-full bg-[#F6F6F5] px-3 py-1 text-xs font-semibold text-[#0A0A0A]">
                {formatSgd(event.priceCents)}
              </span>
              <span className="rounded-full border border-black/10 px-3 py-1 font-mono text-[11px] text-[#525252]">
                {capacityLabel}
              </span>
            </div>

            <h1 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-4xl">
              {event.title}
            </h1>

            <p className="mt-2 text-sm text-[#525252]">
              Hosted by{' '}
              {event.communitySlug ? (
                <Link
                  href={`/communities/${event.communitySlug}`}
                  className="font-semibold text-[#0A0A0A] underline underline-offset-4"
                >
                  {event.hostName}
                </Link>
              ) : (
                <span className="font-semibold text-[#0A0A0A]">{event.hostName}</span>
              )}
            </p>

            {/* Key logistics cards */}
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-black/10 bg-white p-4">
                <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                  <Calendar className="h-3.5 w-3.5 text-[#0A0A0A]" />
                  Date &amp; time
                </p>
                <p className="mt-2 text-sm font-semibold text-[#0A0A0A]">{dateLabel}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#525252]">
                  <Clock className="h-3.5 w-3.5" />
                  {timeLabel}
                </p>
              </div>

              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="group rounded-2xl border border-black/10 bg-white p-4 transition-colors hover:border-[#0A0A0A]"
              >
                <p className="flex items-center justify-between font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#0A0A0A]" />
                    Meeting spot
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#737373] group-hover:text-[#0A0A0A]" />
                </p>
                <p className="mt-2 text-sm font-semibold text-[#0A0A0A] group-hover:underline">
                  {event.locationName}
                </p>
                <p className="mt-0.5 text-xs text-[#525252]">Open directions in Google Maps</p>
              </a>
            </div>

            {/* Spots remaining callout */}
            <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#F6F6F5] px-4 py-3 text-sm">
              <span className="flex items-center gap-2 font-medium text-[#0A0A0A]">
                <Users className="h-4 w-4" />
                {capacityLabel}
              </span>
              {event.pendingCount > 0 && !event.isFull && (
                <span className="font-mono text-[11px] text-[#737373]">
                  {event.pendingCount} checking out
                </span>
              )}
            </div>

            {/* Description */}
            {event.description && (
              <section className="mt-8 border-t border-black/10 pt-6">
                <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#737373]">
                  About this session
                </h2>
                <p className="mt-3 whitespace-pre-line text-sm leading-7 text-[#404040]">
                  {event.description}
                </p>
              </section>
            )}
          </div>

          {/* Right / Mobile RSVP Card */}
          <div className="lg:sticky lg:top-24">
            <EventRsvpForm
              slug={event.slug}
              priceCents={event.priceCents}
              waiverText={event.waiverText}
              isFull={event.isFull}
              waitlistCount={event.waitlistCount}
              isCancelled={event.status === 'CANCELLED'}
            />
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  )
}
