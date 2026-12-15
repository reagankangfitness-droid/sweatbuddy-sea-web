import { prisma } from '@/lib/prisma'
import { stripe } from '@/lib/stripe'

export interface RefundOutcome {
  attempted: boolean
  refunded: boolean
  refundId: string | null
  error?: string
}

/**
 * Safely issue a full Stripe refund for a paid confirmed RSVP (supporting both
 * standard Stripe charges and Stripe Connect destination charges).
 * Idempotent: returns existing refundId if already refunded.
 */
export async function issueRsvpStripeRefund(input: {
  rsvpId: string
  amountCents: number
  stripePaymentIntentId: string | null
  existingRefundId: string | null
}): Promise<RefundOutcome> {
  if (input.existingRefundId) {
    return { attempted: false, refunded: true, refundId: input.existingRefundId }
  }

  if (!input.stripePaymentIntentId || input.amountCents <= 0) {
    return { attempted: false, refunded: false, refundId: null }
  }

  if (!process.env.STRIPE_SECRET_KEY) {
    return {
      attempted: false,
      refunded: false,
      refundId: null,
      error: 'Stripe is not configured on this environment.',
    }
  }

  try {
    const paymentIntent = await stripe.paymentIntents.retrieve(input.stripePaymentIntentId)
    const isConnectTransfer = Boolean(paymentIntent.transfer_data?.destination)

    const refund = await stripe.refunds.create(
      {
        payment_intent: input.stripePaymentIntentId,
        reason: 'requested_by_customer',
        ...(isConnectTransfer ? { reverse_transfer: true, refund_application_fee: true } : {}),
      },
      {
        idempotencyKey: `rsvp-refund-${input.stripePaymentIntentId}`,
      },
    )

    await prisma.eventRsvp.update({
      where: { id: input.rsvpId },
      data: {
        stripeRefundId: refund.id,
        refundedAt: new Date(),
        stripePaymentIntentId: input.stripePaymentIntentId,
      },
    })

    return { attempted: true, refunded: true, refundId: refund.id }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Stripe refund failed.'
    console.error(`[stripe-refund] failed for rsvp ${input.rsvpId}:`, message)
    return {
      attempted: true,
      refunded: false,
      refundId: null,
      error: message,
    }
  }
}

/** Retry only refunds explicitly authorized in the same transaction as cancellation. */
export async function retryPendingRsvpRefunds(): Promise<number> {
  const pending = await prisma.eventRsvp.findMany({
    where: {
      status: { in: ['CANCELLED', 'EXPIRED'] },
      refundRequestedAt: { not: null },
      stripeRefundId: null,
      stripePaymentIntentId: { not: null },
      amountCents: { gt: 0 },
    },
    orderBy: { refundRequestedAt: 'asc' },
    take: 25,
    select: { id: true, amountCents: true, stripePaymentIntentId: true, stripeRefundId: true },
  })
  let refunded = 0
  for (const rsvp of pending) {
    const outcome = await issueRsvpStripeRefund({
      rsvpId: rsvp.id,
      amountCents: rsvp.amountCents,
      stripePaymentIntentId: rsvp.stripePaymentIntentId,
      existingRefundId: rsvp.stripeRefundId,
    })
    if (outcome.refunded) refunded++
  }
  return refunded
}
