import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getAppBaseUrl } from '@/lib/hosted-events'
import {
  expireStaleHoldsTx,
  notifyPromotedAttendees,
  promoteWaitlistInTx,
} from '@/lib/hosted-event-waitlist'

export const runtime = 'nodejs'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string; ticketCode: string }> },
) {
  const { slug, ticketCode } = await context.params
  const now = new Date()

  const result = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM hosted_events WHERE slug = ${slug} FOR UPDATE
    `
    if (locked.length === 0) {
      return { error: 'Event not found.', httpStatus: 404 as const }
    }

    const event = await tx.hostedEvent.findUnique({
      where: { id: locked[0].id },
      include: {
        host: { select: { name: true, clubName: true } },
      },
    })
    if (!event) {
      return { error: 'Event not found.', httpStatus: 404 as const }
    }

    const rsvp = await tx.eventRsvp.findFirst({
      where: { hostedEventId: event.id, ticketCode },
    })
    if (!rsvp) {
      return { error: 'Ticket not found.', httpStatus: 404 as const }
    }

    if (rsvp.status === 'CANCELLED' || rsvp.status === 'EXPIRED') {
      return {
        ok: true as const,
        alreadyCancelled: true,
        rsvpStatus: rsvp.status,
        event,
        promoted: [],
      }
    }

    if (rsvp.checkedInAt) {
      return {
        error: 'This ticket has already been checked in and cannot be cancelled.',
        httpStatus: 400 as const,
      }
    }

    await tx.eventRsvp.update({
      where: { id: rsvp.id },
      data: {
        status: 'CANCELLED',
        cancelledAt: now,
        expiresAt: null,
      },
    })

    await expireStaleHoldsTx(tx, event.id, now)
    const promoted = await promoteWaitlistInTx(tx, event, now)

    return {
      ok: true as const,
      alreadyCancelled: false,
      rsvpStatus: 'CANCELLED',
      event,
      promoted,
    }
  })

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: result.httpStatus })
  }

  const baseUrl = getAppBaseUrl(request.url)
  notifyPromotedAttendees(result.event, result.promoted, baseUrl)

  return NextResponse.json({
    ok: true,
    alreadyCancelled: result.alreadyCancelled,
    status: result.rsvpStatus,
    promotedCount: result.promoted.length,
  })
}
