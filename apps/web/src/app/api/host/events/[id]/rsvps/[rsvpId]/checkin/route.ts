import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'

export const runtime = 'nodejs'

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string; rsvpId: string }> },
) {
  const host = await getCurrentHost(request)
  if (!host) {
    return NextResponse.json({ error: 'Host sign-in required.' }, { status: 401 })
  }

  const { id, rsvpId } = await context.params
  const body = (await request.json().catch(() => null)) as { checkedIn?: unknown } | null

  return prisma.$transaction(async (tx) => {
    // Lock in the same order as cancellations. Other guests can still check in concurrently.
    const [event] = await tx.$queryRaw<Array<{ status: string }>>`
      SELECT status FROM hosted_events WHERE id = ${id} AND host_id = ${host.id} FOR SHARE
    `
    if (!event) {
      return NextResponse.json({ error: 'Event not found.' }, { status: 404 })
    }
    if (event.status !== 'PUBLISHED') {
      return NextResponse.json({ error: 'This session is no longer open.' }, { status: 409 })
    }

    const [rsvp] = await tx.$queryRaw<Array<{ status: string; checkedInAt: Date | null }>>`
      SELECT status, checked_in_at AS "checkedInAt" FROM event_rsvps
      WHERE id = ${rsvpId} AND hosted_event_id = ${id} FOR UPDATE
    `
    if (!rsvp) {
      return NextResponse.json({ error: 'Attendee not found.' }, { status: 404 })
    }
    if (rsvp.status !== 'CONFIRMED') {
      return NextResponse.json({ error: 'Only confirmed guests can check in.' }, { status: 409 })
    }

    const nextCheckedIn =
      typeof body?.checkedIn === 'boolean' ? body.checkedIn : rsvp.checkedInAt === null
    const checkedInAt = nextCheckedIn ? (rsvp.checkedInAt ?? new Date()) : null
    if (checkedInAt !== rsvp.checkedInAt) {
      await tx.eventRsvp.update({
        where: { id: rsvpId },
        data: { checkedInAt },
        select: { id: true },
      })
    }

    return NextResponse.json({
      ok: true,
      id: rsvpId,
      checkedInAt: checkedInAt?.toISOString() ?? null,
    })
  })
}
