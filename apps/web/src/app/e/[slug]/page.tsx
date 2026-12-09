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
    <div className="flex min-h-screen flex-col text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 pt-6 sm:px-6 lg:px-8 lg:pt-10">
        <div className="mb-6 flex items-center justify-between gap-4 border-b border-black/20 pb-3">
          <Link
            href="/this-week"
            className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:text-[#0038FF]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            This week in Singapore
          </Link>
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#525252]">
            [{getCategoryLabel(event.category)}] // SG
          </span>
        </div>

        {query.checkout === 'cancelled' && (
          <div className="mb-6 rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-[#EBEAE4] px-4 py-3 font-mono text-xs text-[#0A0A0A]">
            [CHECKOUT CANCELLED] No charge was made. You can reserve again below while spots last.
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-10">
          {/* Event Details Sheet */}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-[2px] border border-[#0A0A0A] bg-[#0A0A0A] px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#CCFF00]">
                [{getCategoryLabel(event.category)}]
              </span>
              <span className="rounded-[2px] border border-[#0A0A0A] bg-[#CCFF00] px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]">
                {formatSgd(event.priceCents)}
              </span>
              <span className="rounded-[2px] border border-[#0A0A0A] bg-white px-2.5 py-1 font-mono text-[11px] font-bold uppercase text-[#0A0A0A]">
                {capacityLabel}
              </span>
            </div>

            <h1 className="mt-4 text-3xl font-bold uppercase tracking-[-0.03em] text-[#0A0A0A] sm:text-4xl">
              {event.title}
            </h1>

            <p className="mt-2 font-mono text-xs uppercase tracking-wider text-[#525252]">
              HOSTED BY{' '}
              {event.communitySlug ? (
                <Link
                  href={`/communities/${event.communitySlug}`}
                  className="font-bold text-[#0038FF] underline underline-offset-4 hover:text-[#0A0A0A]"
                >
                  {event.hostName}
                </Link>
              ) : (
                <span className="font-bold text-[#0A0A0A]">{event.hostName}</span>
              )}
            </p>

            {/* Key Logistics Modules */}
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <div className="zine-box p-4">
                <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#525252]">
                  <Calendar className="h-3.5 w-3.5 text-[#0A0A0A]" />
                  Date &amp; time
                </p>
                <p className="mt-2 text-sm font-bold text-[#0A0A0A]">{dateLabel}</p>
                <p className="mt-0.5 flex items-center gap-1.5 font-mono text-xs text-[#404040]">
                  <Clock className="h-3.5 w-3.5" />
                  {timeLabel}
                </p>
              </div>

              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="zine-box group p-4 transition-transform hover:-translate-x-[1px] hover:-translate-y-[1px]"
              >
                <p className="flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-wider text-[#525252]">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#0A0A0A]" />
                    Meeting spot
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#0A0A0A]" />
                </p>
                <p className="mt-2 text-sm font-bold text-[#0A0A0A] group-hover:text-[#0038FF] group-hover:underline">
                  {event.locationName}
                </p>
                <p className="mt-0.5 font-mono text-[11px] uppercase text-[#525252]">
                  Open Google Maps →
                </p>
              </a>
            </div>

            {/* Telemetry Capacity Strip */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-[#0A0A0A] px-4 py-3 font-mono text-xs font-bold uppercase tracking-wider text-white">
              <span className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#CCFF00]" />
                <span>{capacityLabel}</span>
              </span>
              {event.pendingCount > 0 && !event.isFull && (
                <span className="text-[11px] text-[#CCFF00]">
                  [{event.pendingCount} CHECKING OUT]
                </span>
              )}
            </div>

            {/* Description */}
            {event.description && (
              <section className="zine-box mt-6 p-5">
                <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#525252]">
                  {'// SESSION BRIEF'}
                </h2>
                <p className="mt-3 whitespace-pre-line text-sm leading-7 text-[#262626]">
                  {event.description}
                </p>
              </section>
            )}
          </div>

          {/* Right / Mobile Ticket Booth */}
          <div className="lg:sticky lg:top-28">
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
