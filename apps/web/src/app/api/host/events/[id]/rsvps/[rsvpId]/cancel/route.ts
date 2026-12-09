import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { getAppBaseUrl } from '@/lib/hosted-events'
import {
  expireStaleHoldsTx,
  notifyPromotedAttendees,
  promoteWaitlistInTx,
} from '@/lib/hosted-event-waitlist'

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

    if (rsvp.status === 'CANCELLED') {
      return { ok: true as const, event, promoted: [], cancelledId: rsvp.id }
    }

    await tx.eventRsvp.update({
      where: { id: rsvp.id },
      data: {
        status: 'CANCELLED',
        cancelledAt: now,
        expiresAt: null,
        checkedInAt: null,
      },
    })

    await expireStaleHoldsTx(tx, event.id, now)
    const promoted = await promoteWaitlistInTx(tx, event, now)

    return {
      ok: true as const,
      event,
      promoted,
      cancelledId: rsvp.id,
    }
  })

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }

  notifyPromotedAttendees(result.event, result.promoted, getAppBaseUrl(request.url))

  return NextResponse.json({
    ok: true,
    cancelledId: result.cancelledId,
    promoted: result.promoted.map((p) => ({
      id: p.id,
      name: p.name,
      ticketCode: p.ticketCode,
      status: p.newStatus,
      expiresAt: p.expiresAt ? p.expiresAt.toISOString() : null,
    })),
  })
}
