import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { getAppBaseUrl, PENDING_HOLD_MS } from '@/lib/hosted-events'
import { notifyPromotedAttendees, type PromotedAttendee } from '@/lib/hosted-event-waitlist'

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

    if (rsvp.status !== 'WAITLISTED') {
      return {
        error: 'Only waitlisted attendees can be promoted.',
        status: 400 as const,
      }
    }

    const isPaid = event.priceCents > 0
    const newStatus: 'CONFIRMED' | 'OFFERED' = isPaid ? 'OFFERED' : 'CONFIRMED'
    const expiresAt = isPaid ? new Date(now.getTime() + PENDING_HOLD_MS) : null

    await tx.eventRsvp.update({
      where: { id: rsvp.id },
      data: {
        status: newStatus,
        amountCents: event.priceCents,
        currency: (event.currency || 'sgd').toLowerCase(),
        promotedAt: now,
        expiresAt,
        paidAt: isPaid ? null : now,
      },
    })

    const promoted: PromotedAttendee = {
      id: rsvp.id,
      ticketCode: rsvp.ticketCode,
      name: rsvp.name,
      email: rsvp.email,
      newStatus,
      expiresAt,
    }

    return { ok: true as const, event, promoted }
  })

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }

  notifyPromotedAttendees(result.event, [result.promoted], getAppBaseUrl(request.url))

  return NextResponse.json({
    ok: true,
    id: result.promoted.id,
    status: result.promoted.newStatus,
    expiresAt: result.promoted.expiresAt ? result.promoted.expiresAt.toISOString() : null,
  })
}
