import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { isValidCronSecret } from '@/lib/cron-auth'
import { getAppBaseUrl } from '@/lib/hosted-events'
import { reconcileAndBackfillEvent } from '@/lib/hosted-event-waitlist'
import { retryPendingRsvpRefunds } from '@/lib/stripe-refunds'
import {
  processEventCancellation,
  processEventReminders,
  reconcileLegacyEventCancellations,
} from '@/lib/hosted-event-operations'
import { retryUnassignedCheckoutRefunds } from '@/lib/unassigned-checkout-refunds'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/**
 * Automated Host Operations Cron:
 * 1. Sweeps all upcoming events with expired PENDING_PAYMENT / OFFERED holds and
 *    cascades FIFO waitlist promotion to the next person in queue.
 * 2. Retries cancellation cleanup and per-attendee reminder deliveries
 *    with QR pass + 1-tap release link to cut no-shows.
 *
 * Protected by `Authorization: Bearer <CRON_SECRET>`.
 * Scheduled every fifteen minutes by Vercel Schedules on Hobby; overlapping
 * invocations use delivery leases.
 */
export async function GET(request: NextRequest) {
  const header = request.headers.get('authorization') ?? ''
  const provided = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!isValidCronSecret(provided, process.env.CRON_SECRET ?? '')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const now = new Date()
  const baseUrl = getAppBaseUrl(request.url)
  const reconciledCancellations = await reconcileLegacyEventCancellations(now)
  const retriedRefunds = await retryPendingRsvpRefunds()
  const unassignedRefunds = await retryUnassignedCheckoutRefunds()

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

  const cancellations = await processEventCancellation(undefined, baseUrl, false)
  const reminders = await processEventReminders(baseUrl, now)

  return NextResponse.json({
    ok: true,
    ranAt: now.toISOString(),
    retriedRefunds,
    reconciledCancellations,
    unassignedRefunds,
    waitlistSweep: {
      sweptEvents,
      totalPromoted,
    },
    cancellations,
    reminders,
  })
}
