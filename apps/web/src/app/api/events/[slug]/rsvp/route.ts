import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { stripe } from '@/lib/stripe'
import {
  formatSgEventDateTime,
  generateTicketCode,
  getAppBaseUrl,
  PENDING_HOLD_MS,
} from '@/lib/hosted-events'
import { sendHostedEventTicketEmail } from '@/lib/event-ticket-email'

const rsvpSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(160),
  email: z.string().trim().email('Please enter a valid email address.').max(255),
  phone: z.string().trim().min(6, 'Please enter a valid phone number.').max(40),
  waiverAccepted: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the liability waiver to RSVP.' }),
  }),
})

class RsvpBusinessError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params
    const rawBody = await request.json().catch(() => null)
    const parsed = rsvpSchema.safeParse(rawBody)

    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Please check your RSVP details.'
      return NextResponse.json({ error: firstError }, { status: 400 })
    }

    const { name, phone } = parsed.data
    const email = parsed.data.email.toLowerCase()
    const now = new Date()

    const txResult = await prisma.$transaction(async (tx) => {
      // Lock the event row to enforce capacity atomically under concurrency
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM hosted_events WHERE slug = ${slug} FOR UPDATE
      `
      if (locked.length === 0) {
        throw new RsvpBusinessError('Event not found.', 404)
      }

      const event = await tx.hostedEvent.findUnique({
        where: { id: locked[0].id },
        include: {
          host: { select: { name: true, clubName: true } },
        },
      })

      if (!event || event.status === 'ARCHIVED') {
        throw new RsvpBusinessError('Event not found.', 404)
      }
      if (event.status === 'CANCELLED') {
        throw new RsvpBusinessError('This session has been cancelled.', 400)
      }

      // Expire stale 15-minute payment holds
      await tx.eventRsvp.updateMany({
        where: {
          hostedEventId: event.id,
          status: 'PENDING_PAYMENT',
          expiresAt: { lte: now },
        },
        data: { status: 'EXPIRED' },
      })

      // If this email is already confirmed, return their existing ticket instead of double-booking
      const existingConfirmed = await tx.eventRsvp.findFirst({
        where: {
          hostedEventId: event.id,
          email,
          status: 'CONFIRMED',
        },
        select: { id: true, ticketCode: true },
      })

      if (existingConfirmed) {
        return {
          mode: 'already_confirmed' as const,
          event,
          rsvpId: existingConfirmed.id,
          ticketCode: existingConfirmed.ticketCode,
        }
      }

      // Release any previous unfinished checkout hold for this exact email before re-checking capacity
      await tx.eventRsvp.updateMany({
        where: {
          hostedEventId: event.id,
          email,
          status: 'PENDING_PAYMENT',
        },
        data: { status: 'EXPIRED' },
      })

      // Count active confirmed + unexpired pending spots
      const activeCount = await tx.eventRsvp.count({
        where: {
          hostedEventId: event.id,
          OR: [
            { status: 'CONFIRMED' },
            { status: 'PENDING_PAYMENT', expiresAt: { gt: now } },
          ],
        },
      })

      if (event.capacity !== null && event.capacity > 0 && activeCount >= event.capacity) {
        throw new RsvpBusinessError(
          'This session is currently full. Check back shortly if a pending checkout expires.',
          409,
        )
      }

      const isPaid = event.priceCents > 0
      const ticketCode = generateTicketCode()

      const rsvp = await tx.eventRsvp.create({
        data: {
          hostedEventId: event.id,
          ticketCode,
          name,
          email,
          phone,
          waiverAcceptedAt: now,
          waiverVersion: 'v1',
          status: isPaid ? 'PENDING_PAYMENT' : 'CONFIRMED',
          amountCents: event.priceCents,
          currency: event.currency || 'sgd',
          expiresAt: isPaid ? new Date(now.getTime() + PENDING_HOLD_MS) : null,
          paidAt: isPaid ? null : now,
        },
      })

      return {
        mode: isPaid ? ('paid' as const) : ('free' as const),
        event,
        rsvpId: rsvp.id,
        ticketCode: rsvp.ticketCode,
      }
    })

    const baseUrl = getAppBaseUrl(request.url)
    const ticketPath = `/e/${txResult.event.slug}/ticket/${txResult.ticketCode}`
    const ticketUrl = `${baseUrl}${ticketPath}`
    const icsUrl = `${baseUrl}/api/events/${txResult.event.slug}/ics`
    const hostName =
      txResult.event.host.clubName || txResult.event.host.name || 'Community Host'

    if (txResult.mode === 'already_confirmed') {
      return NextResponse.json({
        ok: true,
        alreadyConfirmed: true,
        status: 'CONFIRMED',
        ticketCode: txResult.ticketCode,
        ticketUrl: ticketPath,
      })
    }

    if (txResult.mode === 'free') {
      // Fire-and-forget confirmation email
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

      const checkoutSession = await stripe.checkout.sessions.create({
        mode: 'payment',
        payment_method_types: ['card', 'paynow'],
        customer_email: email,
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
        // Stripe enforces a 30-minute minimum on Checkout Session expiration;
        // our DB hold automatically releases PENDING_PAYMENT rows after 15 minutes.
        expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
        metadata: {
          type: 'hosted_event_rsvp',
          hostedEventId: txResult.event.id,
          rsvpId: txResult.rsvpId,
          eventSlug: txResult.event.slug,
          ticketCode: txResult.ticketCode,
        },
        success_url: `${ticketUrl}?checkout=success`,
        cancel_url: `${baseUrl}/e/${txResult.event.slug}?checkout=cancelled`,
      })

      await prisma.eventRsvp.update({
        where: { id: txResult.rsvpId },
        data: { stripeCheckoutSessionId: checkoutSession.id },
      })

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
      // Immediately release the pending spot if Stripe session creation failed
      await prisma.eventRsvp.update({
        where: { id: txResult.rsvpId },
        data: { status: 'EXPIRED' },
      })
      console.error('[api/events/rsvp] Stripe Checkout creation failed:', stripeError)
      return NextResponse.json(
        { error: 'Unable to start Stripe Checkout right now. Please try again.' },
        { status: 502 },
      )
    }
  } catch (error) {
    if (error instanceof RsvpBusinessError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    console.error('[api/events/rsvp] error:', error)
    return NextResponse.json({ error: 'Unable to process RSVP right now.' }, { status: 500 })
  }
}
