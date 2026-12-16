import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { PENDING_HOLD_MINUTES, PENDING_HOLD_MS, parseEventGroupBuckets } from '@/lib/hosted-events'
import { sendHostedEventTicketEmail, sendWaitlistOfferEmail } from '@/lib/event-ticket-email'
import { hasHostedEventEnded } from '@/lib/hosted-event-time'

export interface BackfillEventMeta {
  id: string
  slug: string
  title: string
  startsAt: Date
  endsAt: Date | null
  locationName: string
  locationUrl: string | null
  capacity: number | null
  groupBuckets?: unknown
  priceCents: number
  currency?: string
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
 * Expire payment holds and waitlist offers after their respective deadlines.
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
 * Optionally scoped to a specific groupLabel (case-insensitive).
 */
export async function countActiveSpotsTx(
  tx: Prisma.TransactionClient,
  hostedEventId: string,
  now: Date,
  groupLabel?: string | null,
): Promise<number> {
  return tx.eventRsvp.count({
    where: {
      hostedEventId,
      ...(groupLabel ? { groupLabel: { equals: groupLabel, mode: 'insensitive' } } : {}),
      OR: [
        { status: 'CONFIRMED' },
        { status: { in: ['PENDING_PAYMENT', 'OFFERED'] }, expiresAt: { gt: now } },
      ],
    },
  })
}

/**
 * Atomically backfill open capacity from FIFO WAITLISTED guests.
 * Supports both flat-capacity events and per-group pace/wave buckets.
 * Caller MUST hold a `SELECT ... FOR UPDATE` lock on `hosted_events`.
 */
export async function promoteWaitlistInTx(
  tx: Prisma.TransactionClient,
  event: BackfillEventMeta,
  now: Date,
): Promise<PromotedAttendee[]> {
  if (event.status !== 'PUBLISHED' || hasHostedEventEnded(event, now)) return []

  const buckets = parseEventGroupBuckets(event.groupBuckets)
  const isPaid = event.priceCents > 0
  const newStatus: 'CONFIRMED' | 'OFFERED' = isPaid ? 'OFFERED' : 'CONFIRMED'
  const expiresAt = isPaid ? new Date(now.getTime() + PENDING_HOLD_MS) : null

  let overallRemaining: number
  if (event.capacity === null || event.capacity <= 0) {
    overallRemaining = 50
  } else {
    const totalActive = await countActiveSpotsTx(tx, event.id, now)
    overallRemaining = Math.max(0, event.capacity - totalActive)
  }

  if (overallRemaining <= 0) return []

  const candidates: Array<{ id: string; ticketCode: string; name: string; email: string }> = []

  if (buckets.length > 0) {
    // Promote FIFO per pace/level/wave bucket while respecting overall event capacity
    for (const bucket of buckets) {
      if (overallRemaining <= 0) break
      let bucketOpen = overallRemaining
      if (bucket.capacity !== null && bucket.capacity > 0) {
        const bucketActive = await countActiveSpotsTx(tx, event.id, now, bucket.label)
        bucketOpen = Math.min(overallRemaining, Math.max(0, bucket.capacity - bucketActive))
      }
      if (bucketOpen <= 0) continue

      const bucketCandidates = await tx.eventRsvp.findMany({
        where: {
          hostedEventId: event.id,
          status: 'WAITLISTED',
          groupLabel: { equals: bucket.label, mode: 'insensitive' },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: bucketOpen,
        select: { id: true, ticketCode: true, name: true, email: true },
      })

      candidates.push(...bucketCandidates)
      overallRemaining -= bucketCandidates.length
    }
  } else {
    const flatCandidates = await tx.eventRsvp.findMany({
      where: {
        hostedEventId: event.id,
        status: 'WAITLISTED',
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: overallRemaining,
      select: { id: true, ticketCode: true, name: true, email: true },
    })
    candidates.push(...flatCandidates)
  }

  if (candidates.length === 0) return []

  const promoted: PromotedAttendee[] = []
  for (const candidate of candidates) {
    await tx.eventRsvp.update({
      where: { id: candidate.id },
      data: {
        status: newStatus,
        amountCents: event.priceCents,
        currency: (event.currency || 'sgd').toLowerCase(),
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
 * Compute 1-based FIFO waitlist position for a WAITLISTED RSVP (optionally scoped to groupLabel).
 */
export async function getWaitlistPosition(
  hostedEventId: string,
  rsvpCreatedAt: Date,
  rsvpId: string,
  groupLabel?: string | null,
): Promise<number> {
  const ahead = await prisma.eventRsvp.count({
    where: {
      hostedEventId,
      status: 'WAITLISTED',
      ...(groupLabel ? { groupLabel: { equals: groupLabel, mode: 'insensitive' } } : {}),
      OR: [{ createdAt: { lt: rsvpCreatedAt } }, { createdAt: rsvpCreatedAt, id: { lt: rsvpId } }],
    },
  })
  return ahead + 1
}
