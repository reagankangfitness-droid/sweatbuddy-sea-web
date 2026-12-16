import { NextRequest, NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { prisma } from '@/lib/prisma'
import { stripe } from '@/lib/stripe'
import { getAppBaseUrl, parseEventGroupBuckets } from '@/lib/hosted-events'
import { countActiveSpotsTx, reconcileAndBackfillEvent } from '@/lib/hosted-event-waitlist'
import { sendHostedEventTicketEmail } from '@/lib/event-ticket-email'
import { issueRsvpStripeRefund, syncRsvpStripeRefund } from '@/lib/stripe-refunds'
import { hasHostedEventEnded } from '@/lib/hosted-event-time'
import {
  requestUnassignedCheckoutRefund,
  syncUnassignedCheckoutRefund,
} from '@/lib/unassigned-checkout-refunds'

export const dynamic = 'force-dynamic'

async function confirmRsvpFromCheckout(session: Stripe.Checkout.Session, requestUrl: string) {
  if (session.metadata?.type !== 'hosted_event_rsvp' || session.payment_status !== 'paid') return
  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : (session.payment_intent?.id ?? null)
  if (!paymentIntentId) throw new Error('Paid checkout is missing its payment intent.')

  const candidate = await prisma.eventRsvp.findUnique({
    where: { stripeCheckoutSessionId: session.id },
    select: { id: true, hostedEventId: true },
  })
  if (!candidate) {
    // A superseded checkout must not affect a current ticket. Refund that
    // checkout directly; never write its refund onto another reservation.
    await refundUnassignedCheckout(session, paymentIntentId)
    return
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM hosted_events WHERE id = ${candidate.hostedEventId} FOR UPDATE`
    const existing = await tx.eventRsvp.findUnique({
      where: { id: candidate.id },
      include: {
        hostedEvent: { include: { host: { select: { name: true, clubName: true } } } },
      },
    })
    if (!existing || existing.stripeCheckoutSessionId !== session.id) {
      return { kind: 'unassigned' as const }
    }
    if (existing.status === 'CONFIRMED' && existing.stripePaymentIntentId === paymentIntentId) {
      return { kind: 'duplicate' as const }
    }
    if (existing.status === 'CONFIRMED') return { kind: 'unassigned' as const }
    // A replay of an already-fulfilled payment must preserve a host's explicit
    // cancellation-without-refund decision. Outstanding authorized refunds retry.
    if (
      existing.paidAt &&
      existing.stripePaymentIntentId === paymentIntentId &&
      !existing.refundRequestedAt
    )
      return { kind: 'duplicate' as const }

    const now = new Date()
    const event = existing.hostedEvent
    const validPayment =
      session.mode === 'payment' &&
      session.metadata?.rsvpId === existing.id &&
      session.metadata?.hostedEventId === event.id &&
      session.amount_total === existing.amountCents &&
      session.currency?.toLowerCase() === existing.currency.toLowerCase()
    let canConfirm =
      validPayment &&
      existing.status === 'PENDING_PAYMENT' &&
      existing.expiresAt !== null &&
      existing.expiresAt > now &&
      event.status === 'PUBLISHED' &&
      !hasHostedEventEnded(event, now) &&
      !existing.stripeRefundId

    // The current unexpired hold is included in these counts. Confirmation
    // consumes that hold rather than allocating a second place.
    if (canConfirm && event.capacity !== null && event.capacity > 0) {
      canConfirm = (await countActiveSpotsTx(tx, event.id, now)) <= event.capacity
    }
    const buckets = parseEventGroupBuckets(event.groupBuckets)
    if (canConfirm && buckets.length > 0) {
      const bucket = buckets.find(
        (b) => b.label.toLowerCase() === existing.groupLabel?.toLowerCase(),
      )
      canConfirm = Boolean(bucket)
      if (bucket?.capacity !== null && bucket?.capacity !== undefined && bucket.capacity > 0) {
        canConfirm = (await countActiveSpotsTx(tx, event.id, now, bucket.label)) <= bucket.capacity
      }
    }

    if (!canConfirm) {
      await tx.eventRsvp.update({
        where: { id: existing.id },
        data: {
          ...(existing.status === 'PENDING_PAYMENT' ? { status: 'EXPIRED', expiresAt: null } : {}),
          stripePaymentIntentId: paymentIntentId,
          refundRequestedAt: existing.refundRequestedAt ?? now,
        },
      })
      return { kind: 'refund' as const, existing }
    }

    await tx.eventRsvp.update({
      where: { id: existing.id },
      data: {
        status: 'CONFIRMED',
        paidAt: now,
        expiresAt: null,
        stripePaymentIntentId: paymentIntentId,
      },
    })
    return { kind: 'confirmed' as const, existing }
  })

  if (result.kind === 'unassigned') {
    await refundUnassignedCheckout(session, paymentIntentId)
    return
  }
  if (result.kind === 'duplicate') return

  const existing = result.existing
  if (result.kind === 'refund') {
    const refund = await issueRsvpStripeRefund({
      rsvpId: existing.id,
      amountCents: session.amount_total ?? existing.amountCents,
      stripePaymentIntentId: paymentIntentId,
      existingRefundId:
        existing.stripePaymentIntentId === paymentIntentId ? existing.stripeRefundId : null,
    })
    if (!refund.refunded) {
      // A non-2xx response makes Stripe retry; a rejected payment must not be
      // acknowledged until its money has been safely returned.
      throw new Error('Unable to refund a checkout that cannot be fulfilled.')
    }
    await reconcileAndBackfillEvent(existing.hostedEventId, getAppBaseUrl(requestUrl))
    return
  }

  const baseUrl = getAppBaseUrl(requestUrl)
  const event = existing.hostedEvent
  const hostName = event.host.clubName || event.host.name || 'Community Host'

  void sendHostedEventTicketEmail({
    to: existing.email,
    attendeeName: existing.name,
    eventTitle: event.title,
    hostName,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    locationName: event.locationName,
    locationUrl: event.locationUrl,
    ticketCode: existing.ticketCode,
    amountCents: existing.amountCents,
    ticketUrl: `${baseUrl}/e/${event.slug}/ticket/${existing.ticketCode}`,
    icsUrl: `${baseUrl}/api/events/${event.slug}/ics`,
  })
}

async function refundUnassignedCheckout(session: Stripe.Checkout.Session, paymentIntentId: string) {
  const refund = await requestUnassignedCheckoutRefund({
    checkoutSessionId: session.id,
    stripePaymentIntentId: paymentIntentId,
    amountCents: session.amount_total ?? 0,
  })
  if (!refund.refunded) {
    throw new Error('The unassigned checkout refund has not completed.')
  }
}

async function expireRsvpFromCheckout(session: Stripe.Checkout.Session, requestUrl: string) {
  if (session.metadata?.type !== 'hosted_event_rsvp') return
  const where = { stripeCheckoutSessionId: session.id, status: 'PENDING_PAYMENT' }

  const existing = await prisma.eventRsvp.findFirst({
    where,
    select: { id: true, hostedEventId: true },
  })

  if (!existing) return

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM hosted_events WHERE id = ${existing.hostedEventId} FOR UPDATE`
    await tx.eventRsvp.updateMany({
      where: { id: existing.id, stripeCheckoutSessionId: session.id, status: 'PENDING_PAYMENT' },
      data: { status: 'EXPIRED' },
    })
  })

  // Immediately backfill the freed spot to the next FIFO waitlisted guest
  await reconcileAndBackfillEvent(existing.hostedEventId, getAppBaseUrl(requestUrl))
}

export async function POST(request: NextRequest) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim()
  if (!webhookSecret) {
    console.error('[webhooks/stripe] STRIPE_WEBHOOK_SECRET is not configured')
    return NextResponse.json({ error: 'Webhook secret not configured.' }, { status: 500 })
  }

  const signature = request.headers.get('stripe-signature')
  if (!signature) {
    return NextResponse.json({ error: 'Missing stripe-signature header.' }, { status: 400 })
  }

  let event: Stripe.Event
  try {
    const rawBody = await request.text()
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret)
  } catch (err) {
    console.error('[webhooks/stripe] Signature verification failed:', err)
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 400 })
  }

  try {
    switch (event.type) {
      case 'refund.created':
      case 'refund.updated':
      case 'refund.failed': {
        const refundId = (event.data.object as Stripe.Refund).id
        await syncRsvpStripeRefund(refundId)
        await syncUnassignedCheckoutRefund(refundId)
        break
      }
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        if (session.payment_status === 'paid') {
          await confirmRsvpFromCheckout(session, request.url)
        }
        break
      }
      case 'checkout.session.async_payment_succeeded': {
        const session = event.data.object as Stripe.Checkout.Session
        await confirmRsvpFromCheckout(session, request.url)
        break
      }
      case 'checkout.session.expired':
      case 'checkout.session.async_payment_failed': {
        const session = event.data.object as Stripe.Checkout.Session
        await expireRsvpFromCheckout(session, request.url)
        break
      }
      default:
        break
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('[webhooks/stripe] Handler error:', error)
    return NextResponse.json({ error: 'Webhook handler error.' }, { status: 500 })
  }
}
