import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { getAppBaseUrl } from '@/lib/hosted-events'
import {
  expireStaleHoldsTx,
  notifyPromotedAttendees,
  promoteWaitlistInTx,
} from '@/lib/hosted-event-waitlist'
import { issueRsvpStripeRefund } from '@/lib/stripe-refunds'

export const runtime = 'nodejs'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; rsvpId: string }> },
) {
  const host = await getCurrentHost(request)
  if (!host) {
    return NextResponse.json({ error: 'Host sign-in required.' }, { status: 401 })
  }

  const { id, rsvpId } = await context.params
  const rawBody = (await request.json().catch(() => null)) as { refund?: boolean } | null
  const shouldRefund = rawBody?.refund !== false
  const now = new Date()

  const result = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM hosted_events WHERE id = ${id} FOR UPDATE
    `
    if (locked.length === 0) {
      return { error: 'Event not found.', status: 404 as const }
    }

    const event = await tx.hostedEvent.findUnique({
      where: { id },
      include: {
        host: { select: { name: true, clubName: true } },
      },
    })
    if (!event || event.hostId !== host.id) {
      return { error: 'Event not found.', status: 404 as const }
    }

    const rsvp = await tx.eventRsvp.findFirst({
      where: { id: rsvpId, hostedEventId: event.id },
    })
    if (!rsvp) {
      return { error: 'Attendee not found.', status: 404 as const }
    }

    const refundTarget =
      shouldRefund &&
      (rsvp.status === 'CONFIRMED' || rsvp.status === 'CANCELLED') &&
      rsvp.amountCents > 0 &&
      rsvp.stripePaymentIntentId
        ? {
            rsvpId: rsvp.id,
            amountCents: rsvp.amountCents,
            stripePaymentIntentId: rsvp.stripePaymentIntentId,
            existingRefundId: rsvp.stripeRefundId,
          }
        : null

    await tx.eventRsvp.update({
      where: { id: rsvp.id },
      data: {
        status: 'CANCELLED',
        cancelledAt: rsvp.cancelledAt ?? now,
        expiresAt: null,
        checkedInAt: null,
        refundRequestedAt: refundTarget ? (rsvp.refundRequestedAt ?? now) : undefined,
      },
    })

    await expireStaleHoldsTx(tx, event.id, now)
    const promoted = await promoteWaitlistInTx(tx, event, now)

    return {
      ok: true as const,
      event,
      promoted,
      cancelledId: rsvp.id,
      refundTarget,
    }
  })

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }

  const refundOutcome =
    'refundTarget' in result && result.refundTarget
      ? await issueRsvpStripeRefund({ ...result.refundTarget, retryFailed: true })
      : { attempted: false, refunded: false, refundId: null }

  notifyPromotedAttendees(result.event, result.promoted, getAppBaseUrl(request.url))

  if (result.refundTarget && !refundOutcome.refunded) {
    return NextResponse.json(
      {
        error: 'The attendee is removed. Their refund is pending; please retry shortly.',
        refundPending: true,
      },
      { status: 503 },
    )
  }

  return NextResponse.json({
    ok: true,
    cancelledId: result.cancelledId,
    refunded: refundOutcome.refunded,
    refundId: refundOutcome.refundId,
    refundError: refundOutcome.error ?? null,
    promoted: result.promoted.map((p) => ({
      id: p.id,
      name: p.name,
      ticketCode: p.ticketCode,
      status: p.newStatus,
      expiresAt: p.expiresAt ? p.expiresAt.toISOString() : null,
    })),
  })
}
