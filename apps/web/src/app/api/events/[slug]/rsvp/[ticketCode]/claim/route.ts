import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { stripe } from '@/lib/stripe'
import { formatSgEventDateTime, getAppBaseUrl, CHECKOUT_HOLD_MS } from '@/lib/hosted-events'
import {
  expireStaleHoldsTx,
  notifyPromotedAttendees,
  promoteWaitlistInTx,
  reconcileAndBackfillEvent,
} from '@/lib/hosted-event-waitlist'
import { sendHostedEventTicketEmail } from '@/lib/event-ticket-email'
import { computePlatformFeeCents } from '@/lib/host-ops'
import { checkApiRateLimit } from '@/lib/rate-limit'
import { hasHostedEventEnded } from '@/lib/hosted-event-time'

export const runtime = 'nodejs'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string; ticketCode: string }> },
) {
  const rateLimited = await checkApiRateLimit(request, 'payment')
  if (rateLimited) return rateLimited
  const { slug, ticketCode } = await context.params
  const now = new Date()
  const baseUrl = getAppBaseUrl(request.url)

  const txResult = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM hosted_events WHERE slug = ${slug} FOR UPDATE
    `
    if (locked.length === 0) {
      return { kind: 'error' as const, status: 404, error: 'Event not found.' }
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
    if (!event || event.status !== 'PUBLISHED') {
      return { kind: 'error' as const, status: 404, error: 'Event is no longer open.' }
    }

    await expireStaleHoldsTx(tx, event.id, now)

    const rsvp = await tx.eventRsvp.findFirst({
      where: { hostedEventId: event.id, ticketCode },
    })
    if (!rsvp) {
      return { kind: 'error' as const, status: 404, error: 'Ticket not found.' }
    }

    if (rsvp.status === 'CONFIRMED') {
      return { kind: 'already_confirmed' as const, event, rsvp }
    }

    if (hasHostedEventEnded(event, now)) {
      return { kind: 'error' as const, status: 410, error: 'This session has ended. Registration is closed.' }
    }

    if (rsvp.status === 'PENDING_PAYMENT' && rsvp.expiresAt && rsvp.expiresAt > now) {
      return { kind: 'resume' as const, event, rsvp }
    }

    if (rsvp.status !== 'OFFERED' || (rsvp.expiresAt && rsvp.expiresAt <= now)) {
      const backfilled = await promoteWaitlistInTx(tx, event, now)
      return {
        kind: 'expired' as const,
        event,
        backfilled,
      }
    }

    // Free event edge case: confirm immediately
    if (event.priceCents <= 0) {
      const confirmedRsvp = await tx.eventRsvp.update({
        where: { id: rsvp.id },
        data: {
          status: 'CONFIRMED',
          amountCents: 0,
          currency: (event.currency || 'sgd').toLowerCase(),
          paidAt: now,
          expiresAt: null,
        },
      })
      return { kind: 'confirmed_free' as const, event, rsvp: confirmedRsvp }
    }

    // Checkout needs its own 30-minute hold; the initial offer remains 15 minutes.
    const previousExpiresAt = rsvp.expiresAt
    const checkoutExpiresAt = new Date(now.getTime() + CHECKOUT_HOLD_MS)
    const checkoutRsvp = await tx.eventRsvp.update({
      where: { id: rsvp.id },
      data: {
        status: 'PENDING_PAYMENT',
        amountCents: event.priceCents,
        currency: (event.currency || 'sgd').toLowerCase(),
        paidAt: null,
        expiresAt: checkoutExpiresAt,
        stripeCheckoutSessionId: null,
      },
    })

    return {
      kind: 'checkout' as const,
      event,
      rsvp: checkoutRsvp,
      previousExpiresAt,
      checkoutExpiresAt,
    }
  })

  if (txResult.kind === 'error') {
    return NextResponse.json({ error: txResult.error }, { status: txResult.status })
  }

  if (txResult.kind === 'expired') {
    notifyPromotedAttendees(txResult.event, txResult.backfilled, baseUrl)
    return NextResponse.json(
      {
        error:
          'Your 15-minute spot offer has expired and passed to the next person on the waitlist.',
      },
      { status: 410 },
    )
  }

  const ticketPath = `/e/${txResult.event.slug}/ticket/${txResult.rsvp.ticketCode}`
  const ticketUrl = `${baseUrl}${ticketPath}`

  if (txResult.kind === 'already_confirmed') {
    return NextResponse.json({ ok: true, status: 'CONFIRMED', ticketUrl: ticketPath })
  }

  if (txResult.kind === 'resume') {
    const checkoutId = txResult.rsvp.stripeCheckoutSessionId
    if (!checkoutId) {
      return NextResponse.json(
        { error: 'Checkout is being prepared. Please try again shortly.' },
        { status: 425 },
      )
    }
    const session = await stripe.checkout.sessions.retrieve(checkoutId)
    if (session.status === 'open' && session.expires_at * 1000 > Date.now() && session.url) {
      return NextResponse.json({ ok: true, status: 'PENDING_PAYMENT', checkoutUrl: session.url })
    }
    if (session.status === 'complete') {
      return NextResponse.json({ ok: true, status: 'PENDING_PAYMENT', awaitingPayment: true })
    }
    return NextResponse.json(
      { error: 'This checkout has expired. Please refresh your reservation.' },
      { status: 410 },
    )
  }

  if (txResult.kind === 'confirmed_free') {
    const hostName = txResult.event.host.clubName || txResult.event.host.name || 'Community Host'
    void sendHostedEventTicketEmail({
      to: txResult.rsvp.email,
      attendeeName: txResult.rsvp.name,
      eventTitle: txResult.event.title,
      hostName,
      startsAt: txResult.event.startsAt,
      endsAt: txResult.event.endsAt,
      locationName: txResult.event.locationName,
      locationUrl: txResult.event.locationUrl,
      ticketCode: txResult.rsvp.ticketCode,
      amountCents: 0,
      ticketUrl,
      icsUrl: `${baseUrl}/api/events/${txResult.event.slug}/ics`,
      promotedFromWaitlist: true,
    })
    return NextResponse.json({ ok: true, status: 'CONFIRMED', ticketUrl: ticketPath })
  }

  // Create Stripe Checkout Session outside DB lock
  try {
    const { dateLabel, timeLabel } = formatSgEventDateTime(
      txResult.event.startsAt,
      txResult.event.endsAt,
    )

    const useConnect = Boolean(
      txResult.event.host.stripeAccountId && txResult.event.host.stripeChargesEnabled,
    )
    const feeCents = useConnect ? computePlatformFeeCents(txResult.rsvp.amountCents) : 0

    const checkoutSession = await stripe.checkout.sessions.create(
      {
        mode: 'payment',
        payment_method_types: ['card', 'paynow'],
        customer_email: txResult.rsvp.email,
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
              currency: txResult.rsvp.currency,
              unit_amount: txResult.rsvp.amountCents,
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
          rsvpId: txResult.rsvp.id,
          eventSlug: txResult.event.slug,
          ticketCode: txResult.rsvp.ticketCode,
        },
        success_url: `${ticketUrl}?checkout=success`,
        cancel_url: `${ticketUrl}?checkout=cancelled`,
      },
      {
        idempotencyKey: `rsvp-checkout-${txResult.rsvp.id}-${txResult.checkoutExpiresAt.getTime()}`,
      },
    )

    const bound = await prisma.eventRsvp.updateMany({
      where: {
        id: txResult.rsvp.id,
        status: 'PENDING_PAYMENT',
        expiresAt: txResult.checkoutExpiresAt,
      },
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

    return NextResponse.json({
      ok: true,
      status: 'PENDING_PAYMENT',
      checkoutUrl: checkoutSession.url,
    })
  } catch (err) {
    // Restore OFFERED state if still within original window, otherwise expire & backfill
    if (txResult.previousExpiresAt && txResult.previousExpiresAt > new Date()) {
      await prisma.eventRsvp.updateMany({
        where: {
          id: txResult.rsvp.id,
          status: 'PENDING_PAYMENT',
          stripeCheckoutSessionId: null,
          expiresAt: txResult.checkoutExpiresAt,
        },
        data: { status: 'OFFERED', expiresAt: txResult.previousExpiresAt },
      })
    } else {
      await prisma.eventRsvp.updateMany({
        where: {
          id: txResult.rsvp.id,
          status: 'PENDING_PAYMENT',
          stripeCheckoutSessionId: null,
          expiresAt: txResult.checkoutExpiresAt,
        },
        data: { status: 'EXPIRED' },
      })
      void reconcileAndBackfillEvent(txResult.event.id, baseUrl)
    }
    console.error('[api/events/claim] Stripe Checkout creation failed:', err)
    return NextResponse.json(
      { error: 'Unable to open Stripe Checkout right now. Please try again.' },
      { status: 502 },
    )
  }
}
