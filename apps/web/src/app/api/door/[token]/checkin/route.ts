import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const runtime = 'nodejs'

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params
  if (!token || token.length < 16) {
    return NextResponse.json({ error: 'Invalid door link.' }, { status: 404 })
  }

  const event = await prisma.hostedEvent.findUnique({
    where: { doorToken: token },
    select: { id: true, status: true },
  })
  if (!event || event.status === 'ARCHIVED') {
    return NextResponse.json({ error: 'Door link is invalid or revoked.' }, { status: 404 })
  }

  const body = (await request.json().catch(() => null)) as {
    rsvpId?: string
    ticketCode?: string
    checkedIn?: boolean
  } | null

  if (!body?.rsvpId && !body?.ticketCode) {
    return NextResponse.json({ error: 'Provide rsvpId or ticketCode.' }, { status: 400 })
  }

  const rsvp = body.rsvpId
    ? await prisma.eventRsvp.findFirst({
        where: { id: body.rsvpId, hostedEventId: event.id },
      })
    : await prisma.eventRsvp.findFirst({
        where: {
          hostedEventId: event.id,
          ticketCode: { equals: body.ticketCode!.trim(), mode: 'insensitive' },
        },
      })

  if (!rsvp) {
    return NextResponse.json({ error: 'Ticket not found for this session.' }, { status: 404 })
  }

  if (rsvp.status !== 'CONFIRMED') {
    return NextResponse.json(
      { error: `Guest status is ${rsvp.status.toLowerCase()} (not confirmed).` },
      { status: 400 },
    )
  }

  const nextCheckedIn =
    typeof body.checkedIn === 'boolean' ? body.checkedIn : true
  const checkedInAt = nextCheckedIn ? rsvp.checkedInAt ?? new Date() : null

  const updated = await prisma.eventRsvp.update({
    where: { id: rsvp.id },
    data: { checkedInAt },
    select: {
      id: true,
      name: true,
      ticketCode: true,
      groupLabel: true,
      checkedInAt: true,
    },
  })

  return NextResponse.json({
    ok: true,
    rsvpId: updated.id,
    name: updated.name,
    ticketCode: updated.ticketCode,
    groupLabel: updated.groupLabel,
    alreadyCheckedIn: Boolean(rsvp.checkedInAt) && nextCheckedIn,
    checkedInAt: updated.checkedInAt ? updated.checkedInAt.toISOString() : null,
  })
}
