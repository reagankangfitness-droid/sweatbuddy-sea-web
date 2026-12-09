import { NextRequest, NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { prisma } from '@/lib/prisma'
import { stripe } from '@/lib/stripe'
import { getAppBaseUrl } from '@/lib/hosted-events'
import { reconcileAndBackfillEvent } from '@/lib/hosted-event-waitlist'
import { sendHostedEventTicketEmail } from '@/lib/event-ticket-email'

export const dynamic = 'force-dynamic'

async function confirmRsvpFromCheckout(session: Stripe.Checkout.Session, requestUrl: string) {
  const rsvpId = session.metadata?.rsvpId
  const where = rsvpId
    ? { id: rsvpId }
    : { stripeCheckoutSessionId: session.id }

  const existing = await prisma.eventRsvp.findUnique({
    where,
    include: {
      hostedEvent: {
        include: { host: { select: { name: true, clubName: true } } },
      },
    },
  })

  if (!existing) return

  // Idempotent guard: already confirmed
  if (existing.status === 'CONFIRMED') return

  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id ?? null

  await prisma.eventRsvp.update({
    where: { id: existing.id },
    data: {
      status: 'CONFIRMED',
      paidAt: new Date(),
      expiresAt: null,
      stripeCheckoutSessionId: session.id,
      stripePaymentIntentId: paymentIntentId,
    },
  })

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

async function expireRsvpFromCheckout(session: Stripe.Checkout.Session, requestUrl: string) {
  const rsvpId = session.metadata?.rsvpId
  const where = rsvpId
    ? { id: rsvpId, status: 'PENDING_PAYMENT' }
    : { stripeCheckoutSessionId: session.id, status: 'PENDING_PAYMENT' }

  const existing = await prisma.eventRsvp.findFirst({
    where,
    select: { id: true, hostedEventId: true },
  })

  if (!existing) return

  await prisma.eventRsvp.updateMany({
    where: { id: existing.id, status: 'PENDING_PAYMENT' },
    data: { status: 'EXPIRED' },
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
