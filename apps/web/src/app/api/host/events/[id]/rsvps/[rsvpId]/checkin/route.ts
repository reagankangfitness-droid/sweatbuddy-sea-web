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

  const event = await prisma.hostedEvent.findUnique({
    where: { id },
    select: { id: true, hostId: true },
  })

  if (!event || event.hostId !== host.id) {
    return NextResponse.json({ error: 'Event not found.' }, { status: 404 })
  }

  const rsvp = await prisma.eventRsvp.findFirst({
    where: { id: rsvpId, hostedEventId: event.id },
    select: { id: true, status: true, checkedInAt: true },
  })

  if (!rsvp) {
    return NextResponse.json({ error: 'Attendee not found.' }, { status: 404 })
  }

  let requestedCheckedIn: boolean | undefined
  try {
    const body = (await request.json()) as { checkedIn?: unknown }
    if (typeof body?.checkedIn === 'boolean') {
      requestedCheckedIn = body.checkedIn
    }
  } catch {
    // Allow empty body to toggle current state
  }

  const nextCheckedIn =
    requestedCheckedIn !== undefined ? requestedCheckedIn : rsvp.checkedInAt === null

  const updated = await prisma.eventRsvp.update({
    where: { id: rsvp.id },
    data: {
      checkedInAt: nextCheckedIn ? new Date() : null,
    },
    select: {
      id: true,
      checkedInAt: true,
    },
  })

  return NextResponse.json({
    ok: true,
    id: updated.id,
    checkedInAt: updated.checkedInAt ? updated.checkedInAt.toISOString() : null,
  })
}
