import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { isValidCronSecret } from '@/lib/cron-auth'
import { getAppBaseUrl } from '@/lib/hosted-events'
import { reconcileAndBackfillEvent } from '@/lib/hosted-event-waitlist'
import { sendEventReminder24hEmail } from '@/lib/event-ticket-email'
import { retryPendingRsvpRefunds } from '@/lib/stripe-refunds'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * Automated Host Operations Cron:
 * 1. Sweeps all upcoming events with expired PENDING_PAYMENT / OFFERED holds and
 *    cascades FIFO waitlist promotion to the next person in queue.
 * 2. Sends automated 24h pre-session reminder emails (idempotent via reminder24hSentAt)
 *    with QR pass + 1-tap release link to cut no-shows.
 *
 * Protected by `Authorization: Bearer <CRON_SECRET>`.
 * Safe to invoke on Vercel daily cron OR every 5-10 min from an external scheduler (Upstash QStash / cron-job.org).
 */
export async function GET(request: NextRequest) {
  const header = request.headers.get('authorization') ?? ''
  const provided = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!isValidCronSecret(provided, process.env.CRON_SECRET ?? '')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const now = new Date()
  const baseUrl = getAppBaseUrl(request.url)
  const retriedRefunds = await retryPendingRsvpRefunds()

  // 1. Waitlist expiry sweep across all upcoming published events with expired holds
  const staleRows = await prisma.eventRsvp.findMany({
    where: {
      status: { in: ['PENDING_PAYMENT', 'OFFERED'] },
      expiresAt: { lte: now },
      hostedEvent: {
        status: 'PUBLISHED',
        startsAt: { gte: new Date(now.getTime() - 2 * 60 * 60 * 1000) },
      },
    },
    select: { hostedEventId: true },
    distinct: ['hostedEventId'],
    take: 50,
  })

  let sweptEvents = 0
  let totalPromoted = 0

  for (const row of staleRows) {
    try {
      const promoted = await reconcileAndBackfillEvent(row.hostedEventId, baseUrl)
      sweptEvents++
      totalPromoted += promoted.length
    } catch (err) {
      console.error(`[cron/host-ops] reconcile failed for ${row.hostedEventId}:`, err)
    }
  }

  // 2. Automated 24h pre-session reminder emails
  const windowStart = new Date(now.getTime() + 1 * 60 * 60 * 1000)
  const windowEnd = new Date(now.getTime() + 26 * 60 * 60 * 1000)

  const upcomingForReminder = await prisma.hostedEvent.findMany({
    where: {
      status: 'PUBLISHED',
      reminder24hSentAt: null,
      startsAt: {
        gte: windowStart,
        lte: windowEnd,
      },
    },
    include: {
      host: { select: { name: true, clubName: true } },
      rsvps: {
        where: { status: 'CONFIRMED' },
        select: {
          id: true,
          ticketCode: true,
          name: true,
          email: true,
          groupLabel: true,
        },
      },
    },
    take: 25,
  })

  let remindedEvents = 0
  let reminderEmailsSent = 0

  for (const event of upcomingForReminder) {
    // Atomically claim this event so overlapping cron runs can never double-send reminders
    const claimed = await prisma.hostedEvent.updateMany({
      where: { id: event.id, reminder24hSentAt: null },
      data: { reminder24hSentAt: now },
    })
    if (claimed.count === 0) continue

    remindedEvents++
    if (event.rsvps.length === 0) continue

    const hostName = event.host.clubName || event.host.name || 'Community Host'
    const batchSize = 10
    for (let i = 0; i < event.rsvps.length; i += batchSize) {
      const batch = event.rsvps.slice(i, i + batchSize)
      const results = await Promise.all(
        batch.map((rsvp) =>
          sendEventReminder24hEmail({
            to: rsvp.email,
            attendeeName: rsvp.name,
            eventTitle: event.title,
            hostName,
            startsAt: event.startsAt,
            endsAt: event.endsAt,
            locationName: event.locationName,
            locationUrl: event.locationUrl,
            groupLabel: rsvp.groupLabel,
            ticketCode: rsvp.ticketCode,
            ticketUrl: `${baseUrl}/e/${event.slug}/ticket/${rsvp.ticketCode}`,
          }),
        ),
      )
      reminderEmailsSent += results.filter(Boolean).length
    }
  }

  return NextResponse.json({
    ok: true,
    ranAt: now.toISOString(),
    retriedRefunds,
    waitlistSweep: {
      sweptEvents,
      totalPromoted,
    },
    reminders: {
      remindedEvents,
      reminderEmailsSent,
    },
  })
}
