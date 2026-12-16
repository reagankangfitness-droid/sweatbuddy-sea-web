import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { stripe } from '@/lib/stripe'
import {
  formatSgEventDateTime,
  generateTicketCode,
  getAppBaseUrl,
  parseEventGroupBuckets,
  CHECKOUT_HOLD_MS,
} from '@/lib/hosted-events'
import {
  countActiveSpotsTx,
  expireStaleHoldsTx,
  notifyPromotedAttendees,
  promoteWaitlistInTx,
  reconcileAndBackfillEvent,
} from '@/lib/hosted-event-waitlist'
import {
  sendHostedEventTicketEmail,
  sendWaitlistJoinedEmail,
  sendReservationRecoveryEmail,
} from '@/lib/event-ticket-email'
import { computePlatformFeeCents, extractClientIp } from '@/lib/host-ops'
import { checkApiRateLimit } from '@/lib/rate-limit'
import { hasHostedEventEnded } from '@/lib/hosted-event-time'

const rsvpSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(160),
  email: z.string().trim().email('Please enter a valid email address.').max(255),
  phone: z.string().trim().min(6, 'Please enter a valid phone number.').max(40),
  groupLabel: z.string().trim().max(80).optional().or(z.literal('')),
  emergencyContactName: z.string().trim().max(160).optional().or(z.literal('')),
  emergencyContactPhone: z.string().trim().max(40).optional().or(z.literal('')),
  waiverSignedName: z.string().trim().max(160).optional().or(z.literal('')),
  waiverAccepted: z.literal(true, { error: 'You must accept the liability waiver to RSVP.' }),
  joinWaitlist: z.boolean().optional(),
  goingSolo: z.boolean().optional(),
})

class RsvpBusinessError extends Error {
  status: number
  extra?: Record<string, unknown>
  constructor(message: string, status: number, extra?: Record<string, unknown>) {
    super(message)
    this.status = status
    this.extra = extra
  }
}

export async function POST(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  try {
    const rateLimited = await checkApiRateLimit(request, 'payment')
    if (rateLimited) return rateLimited
    const { slug } = await context.params
    const rawBody = await request.json().catch(() => null)
    const parsed = rsvpSchema.safeParse(rawBody)

    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Please check your RSVP details.'
      return NextResponse.json({ error: firstError }, { status: 400 })
    }

    const {
      name,
      phone,
      groupLabel: rawGroupLabel,
      emergencyContactName: rawIceName,
      emergencyContactPhone: rawIcePhone,
      waiverSignedName: rawWaiverSignedName,
      joinWaitlist,
      goingSolo,
    } = parsed.data
    const email = parsed.data.email.toLowerCase()
    const recoveryLimit = await checkApiRateLimit(request, 'auth', `rsvp-email:${slug}:${email}`)
    if (recoveryLimit) return recoveryLimit
    const waiverSignedName = rawWaiverSignedName?.trim() || name
    const waiverIp = extractClientIp(request)
    const emergencyContactName = rawIceName?.trim() || null
    const emergencyContactPhone = rawIcePhone?.trim() || null
    const now = new Date()

    const txResult = await prisma.$transaction(async (tx) => {
      // Lock the event row to enforce capacity & FIFO waitlist order atomically
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM hosted_events WHERE slug = ${slug} FOR UPDATE
      `
      if (locked.length === 0) {
        throw new RsvpBusinessError('Event not found.', 404)
      }

      const event = await tx.hostedEvent.findUnique({
        where: { id: locked[0].id },
        include: {
          host: {
            select: {
              name: true,
              clubName: true,
              stripeAccountId: true,
              stripeChargesEnabled: true,
            },
          },
        },
      })

      if (!event || event.status === 'ARCHIVED') {
        throw new RsvpBusinessError('Event not found.', 404)
      }
      if (event.status === 'CANCELLED') {
        throw new RsvpBusinessError('This session has been cancelled.', 400)
      }

      // Enforce host's private blocklist quietly (no drama)
      const isBlocked = await tx.hostBlockedAttendee.findUnique({
        where: { hostId_email: { hostId: event.hostId, email } },
        select: { id: true },
      })
      if (isBlocked) {
        throw new RsvpBusinessError("Registration isn't available for this session.", 403)
      }

      // Email is not proof of ownership. Do not disclose or replace a live
      // reservation, including a checkout hold, when an anonymous caller repeats it.
      const existingReservation = await tx.eventRsvp.findFirst({
        where: {
          hostedEventId: event.id,
          email,
          OR: [
            { status: { in: ['CONFIRMED', 'WAITLISTED'] } },
            { status: { in: ['OFFERED', 'PENDING_PAYMENT'] }, expiresAt: { gt: now } },
          ],
        },
        select: { id: true, ticketCode: true, email: true },
      })
      if (existingReservation) {
        return {
          mode: 'recover' as const,
          event,
          backfilled: [],
          rsvpId: existingReservation.id,
          ticketCode: existingReservation.ticketCode,
          recoveryEmail: existingReservation.email,
        }
      }

      if (hasHostedEventEnded(event, now)) {
        throw new RsvpBusinessError('This session has ended. Registration is closed.', 410)
      }

      // Validate emergency contact when required by the host
      if (event.requireEmergencyContact) {
        if (!emergencyContactName || emergencyContactName.length < 2) {
          throw new RsvpBusinessError('Please add an emergency contact name.', 400)
        }
        if (!emergencyContactPhone || emergencyContactPhone.length < 6) {
          throw new RsvpBusinessError('Please add an emergency contact phone number.', 400)
        }
      }

      // Resolve selected pace/level/wave group bucket when event uses grouped slots
      const eventBuckets = parseEventGroupBuckets(event.groupBuckets)
      let selectedBucket: { label: string; capacity: number | null } | null = null
      if (eventBuckets.length > 0) {
        const requested = (rawGroupLabel ?? '').trim().toLowerCase()
        selectedBucket = eventBuckets.find((b) => b.label.toLowerCase() === requested) ?? null
        if (!selectedBucket) {
          throw new RsvpBusinessError(
            'Please pick your pace, level, or wave group before confirming.',
            400,
          )
        }
      }
      const resolvedGroupLabel = selectedBucket?.label ?? null

      // 1. Expire stale 15-minute payment holds & waitlist offers, then backfill FIFO waitlisted guests first
      await expireStaleHoldsTx(tx, event.id, now)
      const backfilled = await promoteWaitlistInTx(tx, event, now)

      // Re-check after waitlist promotion; a previously expired offer can have
      // been replaced by an automatically confirmed waitlist reservation.
      const existingConfirmed = await tx.eventRsvp.findFirst({
        where: { hostedEventId: event.id, email, status: 'CONFIRMED' },
        select: { id: true, ticketCode: true },
      })
      if (existingConfirmed) {
        return {
          mode: 'recover' as const,
          event,
          backfilled,
          rsvpId: existingConfirmed.id,
          ticketCode: existingConfirmed.ticketCode,
          recoveryEmail: email,
        }
      }

      // 3. Deduplicate: already holds an active paid waitlist offer
      const existingOffer = await tx.eventRsvp.findFirst({
        where: {
          hostedEventId: event.id,
          email,
          status: 'OFFERED',
          expiresAt: { gt: now },
        },
        select: { id: true, ticketCode: true },
      })
      if (existingOffer) {
        return {
          mode: 'recover' as const,
          event,
          backfilled,
          rsvpId: existingOffer.id,
          ticketCode: existingOffer.ticketCode,
          recoveryEmail: email,
        }
      }

      const allBackfilled = backfilled

      // 5. Check live capacity (both selected pace/wave group bucket AND overall event cap)
      const activeCount = await countActiveSpotsTx(tx, event.id, now)
      const overallAtCapacity =
        event.capacity !== null && event.capacity > 0 && activeCount >= event.capacity

      let bucketAtCapacity = false
      if (selectedBucket && selectedBucket.capacity !== null && selectedBucket.capacity > 0) {
        const bucketActive = await countActiveSpotsTx(tx, event.id, now, selectedBucket.label)
        bucketAtCapacity = bucketActive >= selectedBucket.capacity
      }

      const isAtCapacity = overallAtCapacity || bucketAtCapacity

      if (isAtCapacity) {
        // Already on waitlist? Return their existing position
        const existingWaitlist = await tx.eventRsvp.findFirst({
          where: { hostedEventId: event.id, email, status: 'WAITLISTED' },
          select: { id: true, ticketCode: true, createdAt: true, groupLabel: true },
        })

        if (existingWaitlist) {
          const ahead = await tx.eventRsvp.count({
            where: {
              hostedEventId: event.id,
              status: 'WAITLISTED',
              ...(existingWaitlist.groupLabel
                ? { groupLabel: { equals: existingWaitlist.groupLabel, mode: 'insensitive' } }
                : {}),
              OR: [
                { createdAt: { lt: existingWaitlist.createdAt } },
                { createdAt: existingWaitlist.createdAt, id: { lt: existingWaitlist.id } },
              ],
            },
          })
          return {
            mode: 'recover' as const,
            event,
            backfilled: allBackfilled,
            rsvpId: existingWaitlist.id,
            ticketCode: existingWaitlist.ticketCode,
            recoveryEmail: email,
            position: ahead + 1,
          }
        }

        if (!joinWaitlist) {
          throw new RsvpBusinessError(
            resolvedGroupLabel
              ? `${resolvedGroupLabel} is currently full. Join the waitlist to be notified automatically if a spot opens.`
              : 'This session is currently full. Join the waitlist to be notified automatically if a spot opens.',
            409,
            { waitlistAvailable: true },
          )
        }

        const ticketCode = generateTicketCode()
        const waitlisted = await tx.eventRsvp.create({
          data: {
            hostedEventId: event.id,
            ticketCode,
            name,
            email,
            phone,
            groupLabel: resolvedGroupLabel,
            goingSolo: Boolean(goingSolo),
            emergencyContactName,
            emergencyContactPhone,
            waiverSignedName,
            waiverAcceptedAt: now,
            waiverVersion: 'v1',
            waiverIp,
            waiverSnapshot: event.waiverText,
            status: 'WAITLISTED',
            amountCents: event.priceCents,
            currency: event.currency || 'sgd',
          },
        })

        const position = await tx.eventRsvp.count({
          where: {
            hostedEventId: event.id,
            status: 'WAITLISTED',
            ...(resolvedGroupLabel
              ? { groupLabel: { equals: resolvedGroupLabel, mode: 'insensitive' } }
              : {}),
            OR: [
              { createdAt: { lt: waitlisted.createdAt } },
              { createdAt: waitlisted.createdAt, id: { lte: waitlisted.id } },
            ],
          },
        })

        return {
          mode: 'waitlisted' as const,
          event,
          backfilled: allBackfilled,
          rsvpId: waitlisted.id,
          ticketCode: waitlisted.ticketCode,
          position,
        }
      }

      // Spot is available! If user was somehow waitlisted previously, clean up old row
      await tx.eventRsvp.updateMany({
        where: { hostedEventId: event.id, email, status: 'WAITLISTED' },
        data: { status: 'CANCELLED', cancelledAt: now },
      })

      const isPaid = event.priceCents > 0
      const ticketCode = generateTicketCode()

      const rsvp = await tx.eventRsvp.create({
        data: {
          hostedEventId: event.id,
          ticketCode,
          name,
          email,
          phone,
          groupLabel: resolvedGroupLabel,
          goingSolo: Boolean(goingSolo),
          emergencyContactName,
          emergencyContactPhone,
          waiverSignedName,
          waiverAcceptedAt: now,
          waiverVersion: 'v1',
          waiverIp,
          waiverSnapshot: event.waiverText,
          status: isPaid ? 'PENDING_PAYMENT' : 'CONFIRMED',
          amountCents: event.priceCents,
          currency: event.currency || 'sgd',
          expiresAt: isPaid ? new Date(now.getTime() + CHECKOUT_HOLD_MS) : null,
          paidAt: isPaid ? null : now,
        },
      })

      return {
        mode: isPaid ? ('paid' as const) : ('free' as const),
        event,
        backfilled: allBackfilled,
        rsvpId: rsvp.id,
        ticketCode: rsvp.ticketCode,
      }
    })

    const baseUrl = getAppBaseUrl(request.url)
    notifyPromotedAttendees(txResult.event, txResult.backfilled, baseUrl)

    const ticketPath = `/e/${txResult.event.slug}/ticket/${txResult.ticketCode}`
    const ticketUrl = `${baseUrl}${ticketPath}`
    const icsUrl = `${baseUrl}/api/events/${txResult.event.slug}/ics`
    const hostName = txResult.event.host.clubName || txResult.event.host.name || 'Community Host'

    if (txResult.mode === 'recover') {
      await sendReservationRecoveryEmail({
        to: txResult.recoveryEmail,
        eventTitle: txResult.event.title,
        ticketUrl,
      })
      return NextResponse.json(
        {
          ok: true,
          recoveryRequired: true,
          message: 'Check your email for a private link to your reservation.',
        },
        { status: 202 },
      )
    }

    if (txResult.mode === 'waitlisted') {
      void sendWaitlistJoinedEmail({
        to: email,
        attendeeName: name,
        eventTitle: txResult.event.title,
        hostName,
        startsAt: txResult.event.startsAt,
        endsAt: txResult.event.endsAt,
        locationName: txResult.event.locationName,
        position: txResult.position,
        statusUrl: ticketUrl,
      })

      return NextResponse.json(
        {
          ok: true,
          status: 'WAITLISTED',
          position: txResult.position,
          ticketCode: txResult.ticketCode,
          ticketUrl: ticketPath,
        },
        { status: 201 },
      )
    }

    if (txResult.mode === 'free') {
      void sendHostedEventTicketEmail({
        to: email,
        attendeeName: name,
        eventTitle: txResult.event.title,
        hostName,
        startsAt: txResult.event.startsAt,
        endsAt: txResult.event.endsAt,
        locationName: txResult.event.locationName,
        locationUrl: txResult.event.locationUrl,
        ticketCode: txResult.ticketCode,
        amountCents: 0,
        ticketUrl,
        icsUrl,
      })

      return NextResponse.json(
        {
          ok: true,
          status: 'CONFIRMED',
          ticketCode: txResult.ticketCode,
          ticketUrl: ticketPath,
        },
        { status: 201 },
      )
    }

    // Paid event: create Stripe Checkout Session (Card + PayNow in SGD) outside DB lock
    try {
      const { dateLabel, timeLabel } = formatSgEventDateTime(
        txResult.event.startsAt,
        txResult.event.endsAt,
      )

      const useConnect = Boolean(
        txResult.event.host.stripeAccountId && txResult.event.host.stripeChargesEnabled,
      )
      const feeCents = useConnect ? computePlatformFeeCents(txResult.event.priceCents) : 0

      const checkoutSession = await stripe.checkout.sessions.create(
        {
          mode: 'payment',
          payment_method_types: ['card', 'paynow'],
          customer_email: email,
          ...(useConnect && txResult.event.host.stripeAccountId
            ? {
                payment_intent_data: {
                  transfer_data: {
                    destination: txResult.event.host.stripeAccountId,
                  },
                  ...(feeCents > 0 ? { application_fee_amount: feeCents } : {}),
                },
              }
            : {}),
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: 'sgd',
                unit_amount: txResult.event.priceCents,
                product_data: {
                  name: txResult.event.title,
                  description: `${dateLabel}, ${timeLabel} · ${txResult.event.locationName}`,
                },
              },
            },
          ],
          expires_at: Math.floor(Date.now() / 1000) + CHECKOUT_HOLD_MS / 1000,
          metadata: {
            type: 'hosted_event_rsvp',
            hostedEventId: txResult.event.id,
            rsvpId: txResult.rsvpId,
            eventSlug: txResult.event.slug,
            ticketCode: txResult.ticketCode,
          },
          success_url: `${ticketUrl}?checkout=success`,
          cancel_url: `${baseUrl}/e/${txResult.event.slug}?checkout=cancelled`,
        },
        { idempotencyKey: `rsvp-checkout-${txResult.rsvpId}` },
      )

      const bound = await prisma.eventRsvp.updateMany({
        where: { id: txResult.rsvpId, status: 'PENDING_PAYMENT', expiresAt: { gt: new Date() } },
        data: {
          stripeCheckoutSessionId: checkoutSession.id,
          expiresAt: new Date(checkoutSession.expires_at * 1000),
        },
      })
      if (bound.count !== 1) {
        await stripe.checkout.sessions.expire(checkoutSession.id)
        return NextResponse.json(
          { error: 'This reservation is no longer available.' },
          { status: 409 },
        )
      }

      return NextResponse.json(
        {
          ok: true,
          status: 'PENDING_PAYMENT',
          ticketCode: txResult.ticketCode,
          ticketUrl: ticketPath,
          checkoutUrl: checkoutSession.url,
        },
        { status: 201 },
      )
    } catch (stripeError) {
      await prisma.eventRsvp.updateMany({
        where: { id: txResult.rsvpId, status: 'PENDING_PAYMENT', stripeCheckoutSessionId: null },
        data: { status: 'EXPIRED' },
      })
      void reconcileAndBackfillEvent(txResult.event.id, baseUrl)
      console.error('[api/events/rsvp] Stripe Checkout creation failed:', stripeError)
      return NextResponse.json(
        { error: 'Unable to start Stripe Checkout right now. Please try again.' },
        { status: 502 },
      )
    }
  } catch (error) {
    if (error instanceof RsvpBusinessError) {
      return NextResponse.json(
        { error: error.message, ...(error.extra ?? {}) },
        { status: error.status },
      )
    }
    console.error('[api/events/rsvp] error:', error)
    return NextResponse.json({ error: 'Unable to process RSVP right now.' }, { status: 500 })
  }
}
