import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { getAppBaseUrl } from '@/lib/hosted-events'
import { sendHostBlastEmail } from '@/lib/event-ticket-email'

export const runtime = 'nodejs'

const blastSchema = z.object({
  subject: z.string().trim().min(2, 'Add a short subject line.').max(160),
  message: z.string().trim().min(4, 'Write a message to send to guests.').max(2000),
  audience: z.enum(['confirmed', 'waitlist', 'all']).default('confirmed'),
})

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const host = await getCurrentHost(request)
  if (!host) {
    return NextResponse.json({ error: 'Host sign-in required.' }, { status: 401 })
  }

  const { id } = await context.params
  const rawBody = await request.json().catch(() => null)
  const parsed = blastSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Check your subject and message.' },
      { status: 400 },
    )
  }

  const event = await prisma.hostedEvent.findUnique({
    where: { id },
    include: {
      host: { select: { name: true, clubName: true, email: true } },
    },
  })

  if (!event || event.hostId !== host.id) {
    return NextResponse.json({ error: 'Event not found.' }, { status: 404 })
  }

  // Prevent accidental spam: max 5 email blasts per event per hour
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000)
  const recentBlasts = await prisma.hostEventBlast.count({
    where: { hostedEventId: event.id, sentAt: { gte: oneHourAgo } },
  })
  if (recentBlasts >= 5) {
    return NextResponse.json(
      { error: 'Blast limit reached (5 updates per hour for this event).' },
      { status: 429 },
    )
  }

  const { subject, message, audience } = parsed.data
  const targetStatuses =
    audience === 'confirmed'
      ? ['CONFIRMED']
      : audience === 'waitlist'
        ? ['WAITLISTED', 'OFFERED']
        : ['CONFIRMED', 'WAITLISTED', 'OFFERED']

  const rsvps = await prisma.eventRsvp.findMany({
    where: {
      hostedEventId: event.id,
      status: { in: targetStatuses },
    },
    select: { email: true, name: true },
  })

  // Deduplicate by lowercase email
  const uniqueRecipients = new Map<string, { email: string; name: string }>()
  for (const r of rsvps) {
    const key = r.email.trim().toLowerCase()
    if (key && !uniqueRecipients.has(key)) {
      uniqueRecipients.set(key, { email: key, name: r.name })
    }
  }

  const recipients = Array.from(uniqueRecipients.values())
  if (recipients.length === 0) {
    return NextResponse.json(
      { error: 'No guests in that audience yet.' },
      { status: 400 },
    )
  }

  const baseUrl = getAppBaseUrl(request.url)
  const eventUrl = `${baseUrl}/e/${event.slug}`
  const hostName = event.host.clubName || event.host.name || 'Community Host'

  let sentCount = 0
  if (process.env.RESEND_API_KEY) {
    const batchSize = 10
    for (let i = 0; i < recipients.length; i += batchSize) {
      const batch = recipients.slice(i, i + batchSize)
      const outcomes = await Promise.all(
        batch.map((recipient) =>
          sendHostBlastEmail({
            to: recipient.email,
            attendeeName: recipient.name,
            hostName,
            replyToEmail: event.host.email,
            eventTitle: event.title,
            startsAt: event.startsAt,
            endsAt: event.endsAt,
            locationName: event.locationName,
            subject,
            message,
            eventUrl,
          }),
        ),
      )
      sentCount += outcomes.filter(Boolean).length
    }
  } else {
    sentCount = recipients.length
  }

  const blast = await prisma.hostEventBlast.create({
    data: {
      hostedEventId: event.id,
      subject,
      body: message,
      audience,
      recipientCount: recipients.length,
    },
  })

  return NextResponse.json({
    ok: true,
    sentCount,
    totalRecipients: recipients.length,
    emailConfigured: Boolean(process.env.RESEND_API_KEY),
    blast: {
      id: blast.id,
      subject: blast.subject,
      body: blast.body,
      audience: blast.audience,
      recipientCount: blast.recipientCount,
      sentAt: blast.sentAt.toISOString(),
    },
  })
}
