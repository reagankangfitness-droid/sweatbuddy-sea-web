import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { generateTicketCode } from '@/lib/hosted-events'
import { extractClientIp } from '@/lib/host-ops'

export const runtime = 'nodejs'

const walkInSchema = z.object({
  name: z.string().trim().min(2, 'Enter guest name.').max(160),
  email: z.string().trim().email('Enter a valid email.').max(255),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  groupLabel: z.string().trim().max(80).optional().or(z.literal('')),
  emergencyContactName: z.string().trim().max(160).optional(),
  emergencyContactPhone: z.string().trim().max(40).optional(),
  waiverAccepted: z.literal(true, {
    error: 'Guest must accept the liability waiver.',
  }),
})

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const host = await getCurrentHost(request)
  if (!host) {
    return NextResponse.json({ error: 'Host sign-in required.' }, { status: 401 })
  }

  const { id } = await context.params
  const rawBody = await request.json().catch(() => null)
  const parsed = walkInSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Check walk-in details.' },
      { status: 400 },
    )
  }

  const event = await prisma.hostedEvent.findUnique({
    where: { id },
    select: {
      id: true, hostId: true, waiverText: true, currency: true, status: true,
      requireEmergencyContact: true,
    },
  })
  if (!event || event.hostId !== host.id) {
    return NextResponse.json({ error: 'Event not found.' }, { status: 404 })
  }
  if (event.status === 'CANCELLED') {
    return NextResponse.json({ error: 'This event is cancelled.' }, { status: 400 })
  }

  const now = new Date()
  const email = parsed.data.email.toLowerCase()
  const phone = parsed.data.phone?.trim() || 'Walk-in'
  const groupLabel = parsed.data.groupLabel?.trim() || null
  const waiverIp = extractClientIp(request)

  // If already confirmed on roster, just check them in cleanly
  const existing = await prisma.eventRsvp.findFirst({
    where: { hostedEventId: event.id, email, status: 'CONFIRMED' },
  })
  const emergencyContactName =
    parsed.data.emergencyContactName || existing?.emergencyContactName || null
  const emergencyContactPhone =
    parsed.data.emergencyContactPhone || existing?.emergencyContactPhone || null
  if (
    event.requireEmergencyContact &&
    (!emergencyContactName || emergencyContactName.length < 2 ||
      !emergencyContactPhone || emergencyContactPhone.length < 6)
  ) {
    return NextResponse.json(
      { error: 'Enter an emergency contact name and phone number.' },
      { status: 400 },
    )
  }
  if (existing) {
    const updated = await prisma.eventRsvp.update({
      where: { id: existing.id },
      data: {
        checkedInAt: existing.checkedInAt ?? now,
        emergencyContactName,
        emergencyContactPhone,
      },
    })
    return NextResponse.json({
      ok: true,
      alreadyRegistered: true,
      rsvp: {
        id: updated.id,
        ticketCode: updated.ticketCode,
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
        groupLabel: updated.groupLabel,
        goingSolo: updated.goingSolo,
        emergencyContactName: updated.emergencyContactName,
        emergencyContactPhone: updated.emergencyContactPhone,
        waiverSignedName: updated.waiverSignedName,
        status: updated.status,
        amountCents: updated.amountCents,
        paidAt: updated.paidAt ? updated.paidAt.toISOString() : null,
        waiverAcceptedAt: updated.waiverAcceptedAt.toISOString(),
        promotedAt: updated.promotedAt ? updated.promotedAt.toISOString() : null,
        cancelledAt: updated.cancelledAt ? updated.cancelledAt.toISOString() : null,
        expiresAt: updated.expiresAt ? updated.expiresAt.toISOString() : null,
        checkedInAt: updated.checkedInAt ? updated.checkedInAt.toISOString() : null,
        createdAt: updated.createdAt.toISOString(),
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
      emergencyContactName,
      emergencyContactPhone,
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
      rsvp: {
        id: created.id,
        ticketCode: created.ticketCode,
        name: created.name,
        email: created.email,
        phone: created.phone,
        groupLabel: created.groupLabel,
        goingSolo: created.goingSolo,
        emergencyContactName: created.emergencyContactName,
        emergencyContactPhone: created.emergencyContactPhone,
        waiverSignedName: created.waiverSignedName,
        status: created.status,
        amountCents: created.amountCents,
        paidAt: created.paidAt ? created.paidAt.toISOString() : null,
        waiverAcceptedAt: created.waiverAcceptedAt.toISOString(),
        promotedAt: null,
        cancelledAt: null,
        expiresAt: null,
        checkedInAt: created.checkedInAt ? created.checkedInAt.toISOString() : null,
        createdAt: created.createdAt.toISOString(),
      },
    },
    { status: 201 },
  )
}
