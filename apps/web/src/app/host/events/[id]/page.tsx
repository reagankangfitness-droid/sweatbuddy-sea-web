import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, ArrowUpRight, Pencil } from 'lucide-react'
import { prisma } from '@/lib/prisma'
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
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import { EventRosterClient, type RosterRsvpItem } from '@/components/host/EventRosterClient'
import { DuplicateEventButton } from '@/components/host/DuplicateEventButton'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Event Roster — SweatBuddies Host',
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

  const [rsvps, latestBeacon, recentBlasts, blockedRows] = await Promise.all([
    prisma.eventRsvp.findMany({
      where: { hostedEventId: event.id },
      orderBy: [{ createdAt: 'desc' }],
    }),
    getLatestHostedBeacon(event.id),
    prisma.hostEventBlast
      .findMany({
        where: { hostedEventId: event.id },
        orderBy: { sentAt: 'desc' },
        take: 10,
      })
      .catch(() => []),
    prisma.hostBlockedAttendee
      .findMany({
        where: { hostId: host.id },
        select: { email: true },
      })
      .catch(() => []),
  ])

  const attendeeEmails = Array.from(
    new Set(rsvps.map((r) => r.email.trim().toLowerCase()).filter(Boolean)),
  )
  const pastCommunityRsvps =
    attendeeEmails.length > 0
      ? await prisma.eventRsvp
          .findMany({
            where: {
              hostedEventId: { not: event.id },
              status: 'CONFIRMED',
              email: { in: attendeeEmails },
              hostedEvent: { status: 'PUBLISHED' },
            },
            select: {
              email: true,
              status: true,
              checkedInAt: true,
              hostedEvent: { select: { startsAt: true } },
            },
            take: 2500,
          })
          .catch(() => [])
      : []

  const reliabilityByEmail = computeAttendeeReliabilityMap(
    pastCommunityRsvps.map((row) => ({
      email: row.email,
      status: row.status,
      checkedInAt: row.checkedInAt,
      eventStartsAt: row.hostedEvent.startsAt,
    })),
  )

  const blockedEmails = blockedRows.map((b) => b.email.toLowerCase())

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
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-20 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        <div className="mb-5">
          <Link
            href="/host"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B665E] transition-colors hover:text-[#0A0A0A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Host workspace
          </Link>
        </div>

        {/* Quiet Luma-style Event Header */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="h-13 w-13 shrink-0 overflow-hidden rounded-xl border border-[#E8E5DF] bg-[#F5F3EE]">
              <EventCoverVisual
                coverImage={event.coverImage}
                title={event.title}
                category={event.category}
                size="thumb"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-xl font-semibold tracking-[-0.025em] text-[#0A0A0A] sm:text-2xl">
                  {event.title}
                </h1>
                {event.status === 'CANCELLED' ? (
                  <span className="shrink-0 text-xs font-medium text-red-700">Cancelled</span>
                ) : event.listedOnMap ? (
                  <span
                    title="Live on map"
                    className="h-2 w-2 shrink-0 rounded-full bg-emerald-500"
                  />
                ) : null}
              </div>
              <p className="mt-0.5 truncate text-xs text-[#6B665E]">
                {dateLabel} · {timeLabel} · {event.locationName} · {formatSgd(event.priceCents)}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <Link
              href={`/e/${event.slug}`}
              target="_blank"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2DFD9] bg-white px-2.5 text-xs font-medium text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
            >
              Event page
              <ArrowUpRight className="h-3.5 w-3.5 text-[#6B665E]" />
            </Link>
            <Link
              href={`/host/events/${event.id}/edit`}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2DFD9] bg-white px-2.5 text-xs font-medium text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
            >
              <Pencil className="h-3.5 w-3.5 text-[#6B665E]" />
              Edit
            </Link>
            <DuplicateEventButton eventId={event.id} label="Clone +7d" compact />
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
          waiverText={event.waiverText}
          requireEmergencyContact={event.requireEmergencyContact}
          initialDoorToken={event.doorToken}
          initialBlasts={recentBlasts.map((b) => ({
            id: b.id,
            subject: b.subject,
            body: b.body,
            audience: b.audience,
            recipientCount: b.recipientCount,
            sentAt: b.sentAt.toISOString(),
          }))}
          initialRsvps={serializedRsvps}
          initialBlockedEmails={blockedEmails}
          initialBeacon={latestBeacon}
          justCreated={query.created === '1'}
        />
      </main>

      <SiteFooter />
    </div>
  )
}
