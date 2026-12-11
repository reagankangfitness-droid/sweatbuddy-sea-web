import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { generateTicketCode } from '@/lib/hosted-events'
import { extractClientIp } from '@/lib/host-ops'

export const runtime = 'nodejs'

const doorWalkInSchema = z.object({
  name: z.string().trim().min(2, 'Enter guest name.').max(160),
  email: z.string().trim().email('Enter a valid email.').max(255),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  groupLabel: z.string().trim().max(80).optional().or(z.literal('')),
  waiverAccepted: z.literal(true, {
    errorMap: () => ({ message: 'Guest must accept the liability waiver.' }),
  }),
})

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params
  if (!token || token.length < 16) {
    return NextResponse.json({ error: 'Invalid door link.' }, { status: 404 })
  }

  const event = await prisma.hostedEvent.findUnique({
    where: { doorToken: token },
    select: { id: true, waiverText: true, currency: true, status: true },
  })
  if (!event || event.status !== 'PUBLISHED') {
    return NextResponse.json({ error: 'Door link is invalid or revoked.' }, { status: 404 })
  }

  const rawBody = await request.json().catch(() => null)
  const parsed = doorWalkInSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Check walk-in details.' },
      { status: 400 },
    )
  }

  const now = new Date()
  const email = parsed.data.email.toLowerCase()
  const phone = parsed.data.phone?.trim() || 'Walk-in'
  const groupLabel = parsed.data.groupLabel?.trim() || null
  const waiverIp = extractClientIp(request)

  const existing = await prisma.eventRsvp.findFirst({
    where: { hostedEventId: event.id, email, status: 'CONFIRMED' },
  })
  if (existing) {
    const updated = existing.checkedInAt
      ? existing
      : await prisma.eventRsvp.update({
          where: { id: existing.id },
          data: { checkedInAt: now },
        })
    return NextResponse.json({
      ok: true,
      alreadyRegistered: true,
      guest: {
        id: updated.id,
        ticketCode: updated.ticketCode,
        name: updated.name,
        groupLabel: updated.groupLabel,
        goingSolo: updated.goingSolo,
        checkedInAt: updated.checkedInAt ? updated.checkedInAt.toISOString() : null,
        emergencyContactName: updated.emergencyContactName,
        emergencyContactPhone: updated.emergencyContactPhone,
      },
    })
  }

  // Clean up any stale waitlist/offer rows for this email before creating walk-in
  await prisma.eventRsvp.updateMany({
    where: {
      hostedEventId: event.id,
      email,
      status: { in: ['WAITLISTED', 'OFFERED', 'PENDING_PAYMENT'] },
    },
    data: { status: 'CANCELLED', cancelledAt: now, expiresAt: null },
  })

  const created = await prisma.eventRsvp.create({
    data: {
      hostedEventId: event.id,
      ticketCode: generateTicketCode(),
      name: parsed.data.name,
      email,
      phone,
      groupLabel,
      goingSolo: false,
      waiverSignedName: parsed.data.name,
      waiverAcceptedAt: now,
      waiverVersion: 'v1',
      waiverIp,
      waiverSnapshot: event.waiverText,
      status: 'CONFIRMED',
      amountCents: 0,
      currency: event.currency || 'sgd',
      paidAt: now,
      checkedInAt: now,
    },
  })

  return NextResponse.json(
    {
      ok: true,
      alreadyRegistered: false,
      guest: {
        id: created.id,
        ticketCode: created.ticketCode,
        name: created.name,
        groupLabel: created.groupLabel,
        goingSolo: created.goingSolo,
        checkedInAt: created.checkedInAt ? created.checkedInAt.toISOString() : null,
        emergencyContactName: created.emergencyContactName,
        emergencyContactPhone: created.emergencyContactPhone,
      },
    },
    { status: 201 },
  )
}
