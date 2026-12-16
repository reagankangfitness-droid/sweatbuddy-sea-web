import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowUpRight } from 'lucide-react'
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
import { RecapPhotoEditor } from '@/components/host/RecapPhotoEditor'
import { canShowRecap, hasRecapPhoto } from '@/lib/recap-photo'
import { SessionInvite } from '@/components/host/SessionInvite'
import { hasHostedEventEnded } from '@/lib/hosted-event-time'
import { invitationFromEvent } from '@/lib/session-invitation'
import { getPublicHostedEventBySlug } from '@/lib/hosted-events'
import { HostWorkspaceHeader } from '@/components/host/HostWorkspaceHeader'
import { SessionMenu } from '@/components/host/WorkspaceMenu'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import { EventRosterClient, type RosterRsvpItem } from '@/components/host/EventRosterClient'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Event Roster — SweatBuddies Host',
}

interface PageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ created?: string; checkin?: string; invite?: string }>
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

  const view =
    query.checkin === '1'
      ? 'checkin'
      : query.created === '1'
        ? 'created'
        : query.invite === '1'
          ? 'invite'
          : null
  if (!host) {
    redirect(
      `/host?next=${encodeURIComponent(`/host/events/${id}${view ? '?' + view + '=1' : ''}`)}`,
    )
  }

  const event = await prisma.hostedEvent.findUnique({
    where: { id },
  })

  if (!event || event.hostId !== host.id) {
    notFound()
  }

  // An invitation only needs guest-facing details. Keep roster data out of its payload.
  if (
    (view === 'created' || view === 'invite') &&
    event.status === 'PUBLISHED' &&
    !hasHostedEventEnded(event)
  ) {
    const publicEvent = await getPublicHostedEventBySlug(event.slug)
    if (publicEvent?.id === event.id && publicEvent.status === 'PUBLISHED') {
      return (
        <SessionInvite
          session={invitationFromEvent(publicEvent)}
          justCreated={view === 'created'}
          origin={getAppBaseUrl()}
          rosterHref={`/host/events/${event.id}`}
        />
      )
    }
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
  const showRecap = canShowRecap(event)
  const hasPhoto = showRecap ? await hasRecapPhoto(event.id) : false

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0A0A0A]">
      <HostWorkspaceHeader host={host} roster />
      <main className="mx-auto w-full max-w-[640px] px-[5%] pb-16 pt-5 sm:px-6 sm:pt-8 lg:max-w-[1120px] lg:px-10 lg:pt-9">
        <div className="relative mb-5 flex items-center gap-3 sm:gap-5 lg:mb-7">
          <div className="size-[72px] shrink-0 overflow-hidden rounded-2xl bg-black/5 max-[360px]:size-14 sm:size-24 lg:size-[108px]">
            <EventCoverVisual
              coverImage={event.coverImage}
              title={event.title}
              category={event.category}
              size="thumb"
            />
          </div>
          <div className="min-w-0 flex-1">
            {event.status === 'CANCELLED' && (
              <p className="mb-1 text-sm font-semibold text-red-700">Session cancelled</p>
            )}
            <h1 className="text-balance max-sm:pr-8 text-[clamp(22px,6vw,34px)] leading-[1.1] font-semibold tracking-[-0.045em] [overflow-wrap:anywhere]">
              {event.title}
            </h1>
            <p className="mt-1.5 text-[13px] font-medium text-[#464740] sm:text-[15px]">
              {dateLabel}
              <span className="hidden sm:inline"> · </span>
              <span className="max-sm:block">{timeLabel}</span>
            </p>
            <p className="mt-0.5 text-balance text-[13px] text-[#5D5E57] sm:text-[15px]">
              {event.locationName} · {formatSgd(event.priceCents)}
            </p>
          </div>
          <Link
            href={`/e/${event.slug}`}
            target="_blank"
            className="hidden min-h-11 items-center gap-2 rounded-full border border-black/20 px-5 text-sm font-medium hover:border-black lg:inline-flex"
          >
            View session
            <ArrowUpRight className="size-4" aria-hidden />
          </Link>
          <div className="-mr-2 self-start max-sm:absolute max-sm:right-0 max-sm:-top-2 lg:self-center">
            <SessionMenu id={event.id} slug={event.slug} title={event.title} />
          </div>
        </div>
        {showRecap && <RecapPhotoEditor eventId={event.id} hasPhoto={hasPhoto} />}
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
          asOf={new Date().toISOString()}
          initialCheckIn={query.checkin === '1'}
          isCancelled={event.status === 'CANCELLED'}
          canInvite={event.status === 'PUBLISHED' && !hasHostedEventEnded(event)}
        />
      </main>
    </div>
  )
}
