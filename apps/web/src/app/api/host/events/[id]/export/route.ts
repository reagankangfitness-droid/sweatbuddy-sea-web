import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { getAppBaseUrl } from '@/lib/hosted-events'
import { reconcileAndBackfillEvent } from '@/lib/hosted-event-waitlist'

export const runtime = 'nodejs'

function escapeCsvCell(value: string | null | undefined): string {
  const raw = value ?? ''
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`
  }
  return neutralized
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const host = await getCurrentHost(request)
  if (!host) {
    return NextResponse.json({ error: 'Host sign-in required.' }, { status: 401 })
  }

  const { id } = await context.params
  const event = await prisma.hostedEvent.findUnique({
    where: { id },
    select: { id: true, slug: true, hostId: true },
  })

  if (!event || event.hostId !== host.id) {
    return NextResponse.json({ error: 'Event not found.' }, { status: 404 })
  }

  await reconcileAndBackfillEvent(event.id, getAppBaseUrl(request.url))

  const rsvps = await prisma.eventRsvp.findMany({
    where: { hostedEventId: event.id },
    orderBy: [{ createdAt: 'asc' }],
  })

  const header = [
    'ticket_code',
    'name',
    'email',
    'phone',
    'group_label',
    'going_solo',
    'status',
    'amount_sgd',
    'paid_at',
    'waiver_signed_name',
    'waiver_accepted_at',
    'waiver_ip',
    'emergency_contact_name',
    'emergency_contact_phone',
    'stripe_refund_id',
    'refunded_at',
    'promoted_at',
    'cancelled_at',
    'checked_in_at',
    'created_at',
  ].join(',')

  const rows = rsvps.map((rsvp) =>
    [
      escapeCsvCell(rsvp.ticketCode),
      escapeCsvCell(rsvp.name),
      escapeCsvCell(rsvp.email),
      escapeCsvCell(rsvp.phone),
      escapeCsvCell(rsvp.groupLabel),
      escapeCsvCell(rsvp.goingSolo ? 'yes' : 'no'),
      escapeCsvCell(rsvp.status),
      escapeCsvCell((rsvp.amountCents / 100).toFixed(2)),
      escapeCsvCell(rsvp.paidAt ? rsvp.paidAt.toISOString() : ''),
      escapeCsvCell(rsvp.waiverSignedName || rsvp.name),
      escapeCsvCell(rsvp.waiverAcceptedAt.toISOString()),
      escapeCsvCell(rsvp.waiverIp),
      escapeCsvCell(rsvp.emergencyContactName),
      escapeCsvCell(rsvp.emergencyContactPhone),
      escapeCsvCell(rsvp.stripeRefundId),
      escapeCsvCell(rsvp.refundedAt ? rsvp.refundedAt.toISOString() : ''),
      escapeCsvCell(rsvp.promotedAt ? rsvp.promotedAt.toISOString() : ''),
      escapeCsvCell(rsvp.cancelledAt ? rsvp.cancelledAt.toISOString() : ''),
      escapeCsvCell(rsvp.checkedInAt ? rsvp.checkedInAt.toISOString() : ''),
      escapeCsvCell(rsvp.createdAt.toISOString()),
    ].join(','),
  )

  const csv = [header, ...rows].join('\r\n') + '\r\n'

  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${event.slug}-roster.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}
