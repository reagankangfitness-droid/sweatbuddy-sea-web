import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, Calendar, MapPin, Pencil } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getCategoryLabel } from '@/lib/directory-constants'
import { getCurrentHost } from '@/lib/host-auth'
import {
  computeAttendeeReliabilityMap,
  formatSgEventDateTime,
  formatSgd,
  getAppBaseUrl,
  parseEventGroupBuckets,
  type PublicHostedEventBeacon,
} from '@/lib/hosted-events'
import { reconcileAndBackfillEvent } from '@/lib/hosted-event-waitlist'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { EventRosterClient, type RosterRsvpItem } from '@/components/host/EventRosterClient'
import { DuplicateEventButton } from '@/components/host/DuplicateEventButton'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Event Roster & Live Ops — SweatBuddies Host',
}

interface PageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ created?: string }>
}

async function getLatestHostedBeacon(eventId: string): Promise<PublicHostedEventBeacon | null> {
  const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000)
  const row = await prisma.sessionStatusBeacon
    .findFirst({
      where: {
        occurrenceKey: `hosted-${eventId}`,
        createdAt: { gte: sixHoursAgo },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        status: true,
        note: true,
        reportedBy: true,
        createdAt: true,
      },
    })
    .catch(() => null)

  if (!row) return null
  return {
    status: row.status as PublicHostedEventBeacon['status'],
    note: row.note,
    reportedBy: row.reportedBy,
    createdAt: row.createdAt.toISOString(),
  }
}

export default async function HostEventRosterPage({ params, searchParams }: PageProps) {
  const [{ id }, query, host] = await Promise.all([params, searchParams, getCurrentHost()])

  if (!host) {
    redirect(`/host?next=${encodeURIComponent(`/host/events/${id}`)}`)
  }

  const event = await prisma.hostedEvent.findUnique({
    where: { id },
  })

  if (!event || event.hostId !== host.id) {
    notFound()
  }

  // Expire any stale unpaid holds/offers and auto-promote waitlisted guests before loading roster
  await reconcileAndBackfillEvent(event.id, getAppBaseUrl())

  const [rsvps, latestBeacon, pastHostRsvps] = await Promise.all([
    prisma.eventRsvp.findMany({
      where: { hostedEventId: event.id },
      orderBy: [{ createdAt: 'desc' }],
    }),
    getLatestHostedBeacon(event.id),
    prisma.eventRsvp
      .findMany({
        where: {
          hostedEventId: { not: event.id },
          status: 'CONFIRMED',
          hostedEvent: {
            hostId: host.id,
            status: 'PUBLISHED',
          },
        },
        select: {
          email: true,
          status: true,
          checkedInAt: true,
          hostedEvent: { select: { startsAt: true } },
        },
        take: 2500,
      })
      .catch(() => []),
  ])

  const reliabilityByEmail = computeAttendeeReliabilityMap(
    pastHostRsvps.map((row) => ({
      email: row.email,
      status: row.status,
      checkedInAt: row.checkedInAt,
      eventStartsAt: row.hostedEvent.startsAt,
    })),
  )

  const groupBuckets = parseEventGroupBuckets(event.groupBuckets)

  const serializedRsvps: RosterRsvpItem[] = rsvps.map((r) => {
    const emailKey = r.email.trim().toLowerCase()
    const history = reliabilityByEmail[emailKey] ?? {
      attendedCount: 0,
      noShowCount: 0,
      tier: 'first_timer' as const,
      badgeLabel: 'First-timer',
    }
    return {
      id: r.id,
      ticketCode: r.ticketCode,
      name: r.name,
      email: r.email,
      phone: r.phone,
      groupLabel: r.groupLabel,
      goingSolo: r.goingSolo,
      emergencyContactName: r.emergencyContactName,
      emergencyContactPhone: r.emergencyContactPhone,
      waiverSignedName: r.waiverSignedName,
      status: r.status,
      amountCents: r.amountCents,
      paidAt: r.paidAt ? r.paidAt.toISOString() : null,
      waiverAcceptedAt: r.waiverAcceptedAt.toISOString(),
      promotedAt: r.promotedAt ? r.promotedAt.toISOString() : null,
      cancelledAt: r.cancelledAt ? r.cancelledAt.toISOString() : null,
      expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
      checkedInAt: r.checkedInAt ? r.checkedInAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      reliability: history,
    }
  })

  const { dateLabel, timeLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-8 lg:pt-12">
        <div className="mb-6 flex items-center justify-between gap-4">
          <Link
            href="/host"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#525252] transition-colors hover:text-[#0A0A0A]"
          >
            <ArrowLeft className="h-4 w-4" />
            All hosted events
          </Link>
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#737373]">
            Live ops &amp; check-in
          </span>
        </div>

        <div className="mb-6 flex flex-col gap-4 border-b border-black/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#0A0A0A] px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-white">
                {getCategoryLabel(event.category)}
              </span>
              <span className="rounded-full bg-[#F6F6F5] px-3 py-1 text-xs font-semibold text-[#0A0A0A]">
                {formatSgd(event.priceCents)}
              </span>
              {event.listedOnMap && event.status === 'PUBLISHED' && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Live on SG Map
                </span>
              )}
              {event.status === 'CANCELLED' && (
                <span className="rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700">
                  Cancelled
                </span>
              )}
            </div>

            <h1 className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-3xl">
              {event.title}
            </h1>

            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#525252]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[#737373]" />
                {dateLabel} · {timeLabel}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#737373]" />
                {event.locationName}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href={`/host/events/${event.id}/edit`}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-black/15 bg-white px-4 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit event
            </Link>
            <DuplicateEventButton eventId={event.id} label="Clone for next week" />
          </div>
        </div>

        <EventRosterClient
          eventId={event.id}
          slug={event.slug}
          title={event.title}
          startsAt={event.startsAt.toISOString()}
          endsAt={event.endsAt ? event.endsAt.toISOString() : null}
          locationName={event.locationName}
          paceOrLevel={event.paceOrLevel}
          sweatTags={event.sweatTags}
          capacity={event.capacity}
          priceCents={event.priceCents}
          groupLabels={groupBuckets.map((b) => b.label)}
          publicPath={`/e/${event.slug}`}
          initialRsvps={serializedRsvps}
          initialBeacon={latestBeacon}
          justCreated={query.created === '1'}
        />
      </main>

      <SiteFooter />
    </div>
  )
}
