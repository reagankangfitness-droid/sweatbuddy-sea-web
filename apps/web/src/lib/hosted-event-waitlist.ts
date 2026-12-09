import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { PENDING_HOLD_MINUTES, PENDING_HOLD_MS } from '@/lib/hosted-events'
import {
  sendHostedEventTicketEmail,
  sendWaitlistOfferEmail,
} from '@/lib/event-ticket-email'

export interface BackfillEventMeta {
  id: string
  slug: string
  title: string
  startsAt: Date
  endsAt: Date | null
  locationName: string
  locationUrl: string | null
  capacity: number | null
  priceCents: number
  status: string
  host: {
    name: string | null
    clubName: string | null
  }
}

export interface PromotedAttendee {
  id: string
  ticketCode: string
  name: string
  email: string
  newStatus: 'CONFIRMED' | 'OFFERED'
  expiresAt: Date | null
}

/**
 * Expire any PENDING_PAYMENT or OFFERED holds past their 15-minute window.
 */
export async function expireStaleHoldsTx(
  tx: Prisma.TransactionClient,
  hostedEventId: string,
  now: Date,
): Promise<number> {
  const result = await tx.eventRsvp.updateMany({
    where: {
      hostedEventId,
      status: { in: ['PENDING_PAYMENT', 'OFFERED'] },
      expiresAt: { lte: now },
    },
    data: { status: 'EXPIRED' },
  })
  return result.count
}

/**
 * Count spots currently occupied (CONFIRMED + unexpired PENDING_PAYMENT + unexpired OFFERED).
 */
export async function countActiveSpotsTx(
  tx: Prisma.TransactionClient,
  hostedEventId: string,
  now: Date,
): Promise<number> {
  return tx.eventRsvp.count({
    where: {
      hostedEventId,
      OR: [
        { status: 'CONFIRMED' },
        { status: { in: ['PENDING_PAYMENT', 'OFFERED'] }, expiresAt: { gt: now } },
      ],
    },
  })
}

/**
 * Atomically backfill open capacity from FIFO WAITLISTED guests.
 * Caller MUST hold a `SELECT ... FOR UPDATE` lock on `hosted_events`.
 */
export async function promoteWaitlistInTx(
  tx: Prisma.TransactionClient,
  event: BackfillEventMeta,
  now: Date,
): Promise<PromotedAttendee[]> {
  if (event.status !== 'PUBLISHED') return []

  let openSpots: number
  if (event.capacity === null || event.capacity <= 0) {
    openSpots = 50
  } else {
    const activeCount = await countActiveSpotsTx(tx, event.id, now)
    openSpots = event.capacity - activeCount
  }

  if (openSpots <= 0) return []

  const candidates = await tx.eventRsvp.findMany({
    where: {
      hostedEventId: event.id,
      status: 'WAITLISTED',
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: openSpots,
    select: {
      id: true,
      ticketCode: true,
      name: true,
      email: true,
    },
  })

  if (candidates.length === 0) return []

  const isPaid = event.priceCents > 0
  const newStatus: 'CONFIRMED' | 'OFFERED' = isPaid ? 'OFFERED' : 'CONFIRMED'
  const expiresAt = isPaid ? new Date(now.getTime() + PENDING_HOLD_MS) : null

  const promoted: PromotedAttendee[] = []
  for (const candidate of candidates) {
    await tx.eventRsvp.update({
      where: { id: candidate.id },
      data: {
        status: newStatus,
        promotedAt: now,
        expiresAt,
        paidAt: isPaid ? null : now,
      },
    })
    promoted.push({
      ...candidate,
      newStatus,
      expiresAt,
    })
  }

  return promoted
}

/**
 * Fire confirmation or 15-min offer emails to newly promoted attendees (outside DB lock).
 */
export function notifyPromotedAttendees(
  event: BackfillEventMeta,
  promoted: PromotedAttendee[],
  baseUrl: string,
): void {
  if (promoted.length === 0) return
  const hostName = event.host.clubName || event.host.name || 'Community Host'
  const icsUrl = `${baseUrl}/api/events/${event.slug}/ics`

  for (const person of promoted) {
    const ticketUrl = `${baseUrl}/e/${event.slug}/ticket/${person.ticketCode}`
    if (person.newStatus === 'CONFIRMED') {
      void sendHostedEventTicketEmail({
        to: person.email,
        attendeeName: person.name,
        eventTitle: event.title,
        hostName,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        locationName: event.locationName,
        locationUrl: event.locationUrl,
        ticketCode: person.ticketCode,
        amountCents: 0,
        ticketUrl,
        icsUrl,
        promotedFromWaitlist: true,
      })
    } else {
      void sendWaitlistOfferEmail({
        to: person.email,
        attendeeName: person.name,
        eventTitle: event.title,
        hostName,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        locationName: event.locationName,
        amountCents: event.priceCents,
        claimUrl: ticketUrl,
        holdMinutes: PENDING_HOLD_MINUTES,
      })
    }
  }
}

/**
 * Atomically lock an event, expire stale holds/offers, and promote FIFO waitlisted guests.
 */
export async function reconcileAndBackfillEvent(
  hostedEventId: string,
  baseUrl: string,
): Promise<PromotedAttendee[]> {
  const now = new Date()
  const result = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM hosted_events WHERE id = ${hostedEventId} FOR UPDATE
    `
    if (locked.length === 0) return null

    const event = await tx.hostedEvent.findUnique({
      where: { id: hostedEventId },
      include: {
        host: { select: { name: true, clubName: true } },
      },
    })
    if (!event) return null

    await expireStaleHoldsTx(tx, event.id, now)
    const promoted = await promoteWaitlistInTx(tx, event, now)
    return { event, promoted }
  })

  if (!result) return []
  notifyPromotedAttendees(result.event, result.promoted, baseUrl)
  return result.promoted
}

/**
 * Compute 1-based FIFO waitlist position for a WAITLISTED RSVP.
 */
export async function getWaitlistPosition(
  hostedEventId: string,
  rsvpCreatedAt: Date,
  rsvpId: string,
): Promise<number> {
  const ahead = await prisma.eventRsvp.count({
    where: {
      hostedEventId,
      status: 'WAITLISTED',
      OR: [
        { createdAt: { lt: rsvpCreatedAt } },
        { createdAt: rsvpCreatedAt, id: { lt: rsvpId } },
      ],
    },
  })
  return ahead + 1
}
