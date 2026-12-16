import { randomUUID } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { stripe } from '@/lib/stripe'
import { issueRsvpStripeRefund } from '@/lib/stripe-refunds'
import { sendEventCancelledEmail, sendEventReminder24hEmail } from '@/lib/event-ticket-email'

const DELIVERY_LEASE_MS = 5 * 60_000
const BATCH_SIZE = 25

const ACTIVE_STATUSES = ['CONFIRMED', 'PENDING_PAYMENT', 'WAITLISTED', 'OFFERED']

/** Old workers can still accept a cancellation between schema migration and
 * traffic cutover. Reconcile that window on every scheduled pass as well. */
export async function reconcileLegacyEventCancellations(now = new Date()): Promise<number> {
  const events = await prisma.hostedEvent.findMany({
    where: { status: 'CANCELLED', rsvps: { some: { status: { in: ACTIVE_STATUSES } } } },
    select: { id: true },
    orderBy: { updatedAt: 'asc' },
    take: BATCH_SIZE,
  })
  let cancelled = 0
  for (const candidate of events) {
    cancelled += await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM hosted_events WHERE id = ${candidate.id} FOR UPDATE`
      const event = await tx.hostedEvent.findUnique({
        where: { id: candidate.id },
        select: { status: true, updatedAt: true },
      })
      if (event?.status !== 'CANCELLED') return 0
      const active = { hostedEventId: candidate.id, status: { in: ACTIVE_STATUSES } }
      await tx.eventRsvp.updateMany({
        where: {
          ...active,
          amountCents: { gt: 0 },
          stripePaymentIntentId: { not: null },
          refundRequestedAt: null,
        },
        data: { refundRequestedAt: now },
      })
      const result = await tx.eventRsvp.updateMany({
        where: active,
        data: {
          status: 'CANCELLED',
          cancellationReason: 'EVENT_CANCELLED',
          cancelledAt: event.updatedAt,
          expiresAt: null,
        },
      })
      return result.count
    })
  }
  return cancelled
}

interface DeliveryPayload {
  to: string
  attendeeName: string
  eventTitle: string
  hostName: string
  startsAt: string
  endsAt: string | null
  locationName: string
  locationUrl: string | null
  groupLabel: string | null
  ticketCode: string
  ticketUrl: string
  refundRequested: boolean
}

/** A per-recipient lease survives worker termination. The provider key closes the
 * usual gap between accepting an email and recording its delivery in our DB. */
export async function deliverEventEmail(
  input: {
    rsvpId: string
    kind: 'REMINDER24H' | 'CANCELLATION'
    version: Date
    payload: DeliveryPayload
  },
  now = new Date(),
): Promise<boolean> {
  const delivery = await prisma.eventEmailDelivery.upsert({
    where: {
      rsvpId_kind_version: { rsvpId: input.rsvpId, kind: input.kind, version: input.version },
    },
    create: {
      rsvpId: input.rsvpId,
      kind: input.kind,
      version: input.version,
      payload: input.payload as unknown as Prisma.InputJsonValue,
    },
    update: {},
  })
  if (delivery.sentAt) return false

  const claimToken = randomUUID()
  const claimed = await prisma.eventEmailDelivery.updateMany({
    where: {
      id: delivery.id,
      sentAt: null,
      OR: [
        { claimedAt: null },
        { claimedAt: { lte: new Date(now.getTime() - DELIVERY_LEASE_MS) } },
      ],
    },
    data: { claimToken, claimedAt: now, lastAttemptAt: now },
  })
  if (claimed.count !== 1) return false

  // Keep retry payloads stable even if the host edits the event between attempts.
  const saved = delivery.payload as unknown as DeliveryPayload
  const email = {
    ...saved,
    startsAt: new Date(saved.startsAt),
    endsAt: saved.endsAt ? new Date(saved.endsAt) : null,
    idempotencyKey: `event-email/${delivery.id}`,
  }
  let sent = false
  let error: string | null = null
  try {
    sent =
      input.kind === 'REMINDER24H'
        ? await sendEventReminder24hEmail(email)
        : await sendEventCancelledEmail(email)
    if (!sent) error = 'Email provider did not accept delivery.'
  } catch (err) {
    error = err instanceof Error ? err.message.slice(0, 500) : 'Email delivery failed.'
  }
  await prisma.eventEmailDelivery.updateMany({
    where: { id: delivery.id, claimToken, sentAt: null },
    data: { sentAt: sent ? new Date() : null, claimedAt: null, claimToken: null, lastError: error },
  })
  return sent
}

type OperationRsvp = Prisma.EventRsvpGetPayload<{
  include: { hostedEvent: { include: { host: true } } }
}>

function emailPayload(rsvp: OperationRsvp, baseUrl: string): DeliveryPayload {
  const event = rsvp.hostedEvent
  return {
    to: rsvp.email,
    attendeeName: rsvp.name,
    eventTitle: event.title,
    hostName: event.host.clubName || event.host.name || 'Community Host',
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt?.toISOString() ?? null,
    locationName: event.locationName,
    locationUrl: event.locationUrl,
    groupLabel: rsvp.groupLabel,
    ticketCode: rsvp.ticketCode,
    ticketUrl: `${baseUrl}/e/${event.slug}/ticket/${rsvp.ticketCode}`,
    refundRequested: Boolean(rsvp.refundRequestedAt && rsvp.stripePaymentIntentId),
  }
}

export async function processEventReminders(baseUrl: string, now = new Date()) {
  const leaseExpired = new Date(now.getTime() - DELIVERY_LEASE_MS)
  const windowEnd = new Date(now.getTime() + 26 * 60 * 60_000)
  // Compare each delivery's version with its event date in SQL. This admits late
  // registrants and rescheduled sessions without repeatedly scanning sent rows.
  const candidates = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT r.id FROM event_rsvps r
    JOIN hosted_events e ON e.id = r.hosted_event_id
    LEFT JOIN event_email_deliveries d ON d.rsvp_id = r.id
      AND d.kind = 'REMINDER24H' AND d.version = e.starts_at
    WHERE r.status = 'CONFIRMED' AND e.status = 'PUBLISHED'
      AND e.starts_at > ${now} AND e.starts_at <= ${windowEnd}
      AND d.sent_at IS NULL AND (d.claimed_at IS NULL OR d.claimed_at <= ${leaseExpired})
    ORDER BY d.last_attempt_at ASC NULLS FIRST, e.starts_at, r.id
    LIMIT ${BATCH_SIZE}
  `
  if (candidates.length === 0) return { remindedEvents: 0, reminderEmailsSent: 0 }
  const rsvps = await prisma.eventRsvp.findMany({
    where: {
      id: { in: candidates.map((r) => r.id) },
      status: 'CONFIRMED',
      hostedEvent: { status: 'PUBLISHED', startsAt: { gt: now, lte: windowEnd } },
    },
    include: { hostedEvent: { include: { host: true } } },
  })
  const reminded = new Set<string>()
  let reminderEmailsSent = 0
  for (const rsvp of rsvps) {
    if (
      await deliverEventEmail(
        {
          rsvpId: rsvp.id,
          kind: 'REMINDER24H',
          version: rsvp.hostedEvent.startsAt,
          payload: emailPayload(rsvp, baseUrl),
        },
        now,
      )
    ) {
      reminderEmailsSent++
      reminded.add(rsvp.hostedEventId)
    }
  }
  return { remindedEvents: reminded.size, reminderEmailsSent }
}

/** Also called by cron without an event ID to finish work interrupted after the
 * event/RSVP transaction committed. Provider failures leave durable retry state. */
export async function processEventCancellation(
  eventId: string | undefined,
  baseUrl: string,
  includeRefunds = true,
) {
  const scope = {
    ...(eventId ? { hostedEventId: eventId } : {}),
    status: 'CANCELLED',
    cancellationReason: 'EVENT_CANCELLED',
  }
  const checkouts = await prisma.eventRsvp.findMany({
    where: { ...scope, stripeCheckoutSessionId: { not: null }, checkoutClosedAt: null },
    orderBy: [
      { checkoutCleanupAttemptedAt: { sort: 'asc', nulls: 'first' } },
      { cancelledAt: 'asc' },
    ],
    take: BATCH_SIZE,
  })
  for (const rsvp of checkouts) {
    try {
      await prisma.eventRsvp.update({
        where: { id: rsvp.id },
        data: { checkoutCleanupAttemptedAt: new Date() },
      })
      const session = await stripe.checkout.sessions.retrieve(rsvp.stripeCheckoutSessionId!)
      if (session.status === 'open') await stripe.checkout.sessions.expire(session.id)
      else if (session.status !== 'complete' && session.status !== 'expired')
        throw new Error('Checkout state is unavailable.')
      await prisma.eventRsvp.update({
        where: { id: rsvp.id },
        data: { checkoutClosedAt: new Date() },
      })
    } catch {
      console.warn('[event-cancellation] Checkout cleanup will retry.')
    }
  }
  if (includeRefunds) {
    const refunds = await prisma.eventRsvp.findMany({
      where: {
        ...scope,
        refundRequestedAt: { not: null },
        refundedAt: null,
        stripePaymentIntentId: { not: null },
        amountCents: { gt: 0 },
      },
      orderBy: { refundCheckedAt: { sort: 'asc', nulls: 'first' } },
      take: BATCH_SIZE,
    })
    for (const rsvp of refunds) {
      await issueRsvpStripeRefund({
        rsvpId: rsvp.id,
        amountCents: rsvp.amountCents,
        stripePaymentIntentId: rsvp.stripePaymentIntentId,
        existingRefundId: rsvp.stripeRefundId,
      })
    }
  }

  const now = new Date()
  const leaseExpired = new Date(now.getTime() - DELIVERY_LEASE_MS)
  const scopedEventId = eventId ?? null
  const candidates = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT r.id FROM event_rsvps r
    LEFT JOIN event_email_deliveries d ON d.rsvp_id = r.id
      AND d.kind = 'CANCELLATION' AND d.version = r.cancelled_at
    WHERE r.status = 'CANCELLED' AND r.cancellation_reason = 'EVENT_CANCELLED'
      AND r.cancelled_at IS NOT NULL
      AND (${scopedEventId}::text IS NULL OR r.hosted_event_id = ${scopedEventId})
      AND d.sent_at IS NULL AND (d.claimed_at IS NULL OR d.claimed_at <= ${leaseExpired})
    ORDER BY d.last_attempt_at ASC NULLS FIRST, r.cancelled_at, r.id
    LIMIT ${BATCH_SIZE}
  `
  const rsvps = candidates.length
    ? await prisma.eventRsvp.findMany({
        where: { ...scope, id: { in: candidates.map((r) => r.id) } },
        include: { hostedEvent: { include: { host: true } } },
      })
    : []
  let notified = 0
  for (const rsvp of rsvps) {
    if (
      rsvp.cancelledAt &&
      (await deliverEventEmail(
        {
          rsvpId: rsvp.id,
          kind: 'CANCELLATION',
          version: rsvp.cancelledAt,
          payload: emailPayload(rsvp, baseUrl),
        },
        now,
      ))
    )
      notified++
  }
  const [checkoutsPending, refundsPending, notificationRows] = await Promise.all([
    prisma.eventRsvp.count({
      where: { ...scope, stripeCheckoutSessionId: { not: null }, checkoutClosedAt: null },
    }),
    prisma.eventRsvp.count({
      where: {
        ...scope,
        refundRequestedAt: { not: null },
        refundedAt: null,
        stripePaymentIntentId: { not: null },
        amountCents: { gt: 0 },
      },
    }),
    prisma.$queryRaw<Array<{ count: number }>>`
      SELECT COUNT(*)::int AS count FROM event_rsvps r
      LEFT JOIN event_email_deliveries d ON d.rsvp_id = r.id
        AND d.kind = 'CANCELLATION' AND d.version = r.cancelled_at
      WHERE r.status = 'CANCELLED' AND r.cancellation_reason = 'EVENT_CANCELLED'
        AND r.cancelled_at IS NOT NULL AND d.sent_at IS NULL
        AND (${scopedEventId}::text IS NULL OR r.hosted_event_id = ${scopedEventId})
    `,
  ])
  return {
    notified,
    notificationsPending: notificationRows[0]?.count ?? 0,
    refundsPending,
    checkoutsPending,
  }
}
