import type Stripe from 'stripe'
import { prisma } from '@/lib/prisma'
import { stripe } from '@/lib/stripe'

export interface RefundOutcome {
  attempted: boolean
  refunded: boolean
  refundId: string | null
  status?: string | null
  error?: string
}

function paymentIntentId(refund: Stripe.Refund): string | null {
  return typeof refund.payment_intent === 'string'
    ? refund.payment_intent
    : (refund.payment_intent?.id ?? null)
}

/** Only successful refunds count as returned money. The Charge amount_refunded
 * can include refunds which are still pending, so inspect every refund page. */
export async function getStripeRefundProgress(
  refund: Stripe.Refund,
  amountCents: number,
  intentId = paymentIntentId(refund),
) {
  if (refund.status === 'succeeded' && refund.amount >= amountCents) {
    return {
      fullyRefunded: refund.status === 'succeeded' && refund.amount >= amountCents,
      status: refund.status,
      remainingCents: Math.max(
        0,
        amountCents - (refund.status === 'succeeded' ? refund.amount : 0),
      ),
      pendingCents: ['pending', 'requires_action'].includes(refund.status ?? '')
        ? refund.amount
        : 0,
      aggregate: false,
    }
  }
  if (!intentId) throw new Error('Refund is missing its payment intent.')
  const refunds = new Map<string, Stripe.Refund>([[refund.id, refund]])
  let cursor: string | undefined
  for (let pageNumber = 0; pageNumber < 100; pageNumber++) {
    const page = await stripe.refunds.list({
      payment_intent: intentId,
      limit: 100,
      ...(cursor ? { starting_after: cursor } : {}),
    })
    for (const entry of page.data) refunds.set(entry.id, entry)
    if (!page.has_more) {
      const succeededCents = [...refunds.values()].reduce(
        (sum, entry) => sum + (entry.status === 'succeeded' ? entry.amount : 0),
        0,
      )
      const pendingCents = [...refunds.values()].reduce(
        (sum, entry) =>
          sum + (['pending', 'requires_action'].includes(entry.status ?? '') ? entry.amount : 0),
        0,
      )
      const latest = refunds.get(refund.id)!
      const fullyRefunded = succeededCents >= amountCents
      return {
        fullyRefunded,
        status: fullyRefunded
          ? 'succeeded'
          : latest.status === 'succeeded'
            ? 'partial'
            : latest.status,
        remainingCents: Math.max(0, amountCents - succeededCents),
        pendingCents,
        aggregate: true,
      }
    }
    const next = page.data.at(-1)?.id
    if (!next || next === cursor) throw new Error('Refund pagination did not advance.')
    cursor = next
  }
  throw new Error('Refund history is too large to reconcile safely.')
}

/** Persist the current attempt, respecting provider observation order. A refund
 * which succeeded can later be returned/failed by the bank. */
async function recordRefund(
  rsvpId: string,
  intentId: string,
  amountCents: number,
  refund: Stripe.Refund,
  previousRefundId: string | null,
  observedAt: Date,
): Promise<RefundOutcome & { stale?: boolean; remainingCents?: number; pendingCents?: number }> {
  const progress = await getStripeRefundProgress(refund, amountCents, intentId)
  const { fullyRefunded, status } = progress
  const written = await prisma.eventRsvp.updateMany({
    where: {
      id: rsvpId,
      stripePaymentIntentId: intentId,
      AND: [
        { OR: [{ stripeRefundId: previousRefundId }, { stripeRefundId: refund.id }] },
        {
          OR: [
            // A new attempt may replace its predecessor even if a concurrent
            // check observed that predecessor after creation began.
            ...(previousRefundId !== refund.id ? [{ stripeRefundId: previousRefundId }] : []),
            { refundCheckedAt: null },
            { refundCheckedAt: { lte: observedAt } },
          ],
        },
        ...((progress.aggregate && (fullyRefunded || status === 'partial')) ||
        ['failed', 'canceled'].includes(status ?? '')
          ? []
          : [
              {
                OR: [
                  { stripeRefundId: { not: refund.id } },
                  { stripeRefundStatus: null },
                  {
                    stripeRefundStatus: {
                      notIn: fullyRefunded
                        ? ['failed', 'canceled']
                        : ['succeeded', 'failed', 'canceled'],
                    },
                  },
                ],
              },
            ]),
      ],
    },
    data: {
      stripeRefundId: refund.id,
      stripeRefundStatus: status,
      refundCheckedAt: observedAt,
      refundedAt: fullyRefunded ? new Date() : null,
    },
  })
  if (written.count === 0) {
    const current = await prisma.eventRsvp.findUnique({
      where: { id: rsvpId },
      select: { stripeRefundId: true, stripeRefundStatus: true },
    })
    return {
      attempted: true,
      refunded: current?.stripeRefundStatus === 'succeeded',
      refundId: current?.stripeRefundId ?? null,
      status: current?.stripeRefundStatus ?? null,
      stale: true,
    }
  }
  return {
    attempted: true,
    refunded: fullyRefunded,
    refundId: refund.id,
    status,
    remainingCents: progress.remainingCents,
    pendingCents: progress.pendingCents,
    ...(!fullyRefunded
      ? {
          error:
            status === 'failed' || status === 'canceled'
              ? 'The refund failed. Please retry or contact the host for help.'
              : status === 'partial'
                ? 'Only part of this payment has been refunded. Please contact the host.'
                : 'Your refund is still processing.',
        }
      : {}),
  }
}

/** A refund ID alone is not evidence that the customer received their money. */
export async function issueRsvpStripeRefund(input: {
  rsvpId: string
  amountCents: number
  stripePaymentIntentId: string | null
  existingRefundId: string | null
  retryFailed?: boolean
}): Promise<RefundOutcome> {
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
    const current = await prisma.eventRsvp.findUnique({
      where: { id: input.rsvpId },
      select: {
        stripeRefundId: true,
        stripeRefundStatus: true,
        stripePaymentIntentId: true,
        refundRequestedAt: true,
      },
    })
    if (!current || current.stripePaymentIntentId !== input.stripePaymentIntentId) {
      return {
        attempted: false,
        refunded: false,
        refundId: null,
        error: 'The payment does not match this reservation.',
      }
    }
    // Record the attempt before provider I/O. Timeouts and worker termination
    // must rotate this row behind other pending refunds on the next sweep.
    const observedAt = new Date()
    const checked = await prisma.eventRsvp.updateMany({
      where: {
        id: input.rsvpId,
        stripePaymentIntentId: input.stripePaymentIntentId,
        OR: [{ refundCheckedAt: null }, { refundCheckedAt: { lte: observedAt } }],
      },
      data: { refundCheckedAt: observedAt },
    })
    if (checked.count !== 1) {
      return {
        attempted: false,
        refunded: false,
        refundId: null,
        error: 'The payment no longer matches this reservation.',
      }
    }

    const storedRefundId = current.stripeRefundId ?? input.existingRefundId
    // Recover an attempt accepted by Stripe before a DB failure or before its
    // idempotency response expired. A fully refunded PI must not be recreated.
    const existing = storedRefundId
      ? await stripe.refunds.retrieve(storedRefundId)
      : (await stripe.refunds.list({ payment_intent: input.stripePaymentIntentId, limit: 100 }))
          .data[0]
    const existingRefundId = existing?.id ?? storedRefundId
    let remainingToRefund: number | undefined
    if (existing) {
      const outcome = await recordRefund(
        input.rsvpId,
        input.stripePaymentIntentId,
        input.amountCents,
        existing,
        storedRefundId,
        observedAt,
      )
      const canCompletePartial =
        outcome.status === 'partial' &&
        Boolean(current.refundRequestedAt) &&
        input.retryFailed &&
        (outcome.remainingCents ?? 0) > 0 &&
        outcome.pendingCents === 0
      const canRetryFailure =
        ['failed', 'canceled'].includes(outcome.status ?? '') &&
        input.retryFailed &&
        outcome.pendingCents === 0
      if (outcome.stale || outcome.refunded || (!canRetryFailure && !canCompletePartial)) {
        return outcome
      }
      if (canCompletePartial || (outcome.remainingCents ?? input.amountCents) < input.amountCents)
        remainingToRefund = outcome.remainingCents
    }

    const paymentIntent = await stripe.paymentIntents.retrieve(input.stripePaymentIntentId)
    const isConnectTransfer = Boolean(paymentIntent.transfer_data?.destination)
    const createdAt = new Date()
    const created = await stripe.refunds.create(
      {
        payment_intent: input.stripePaymentIntentId,
        ...(remainingToRefund ? { amount: remainingToRefund } : {}),
        reason: 'requested_by_customer',
        ...(isConnectTransfer ? { reverse_transfer: true, refund_application_fee: true } : {}),
      },
      {
        // Concurrent explicit retries of one failed attempt share a key.
        idempotencyKey: `rsvp-refund-${input.stripePaymentIntentId}${existingRefundId ? `-retry-${existingRefundId}` : ''}${remainingToRefund ? `-remaining-${remainingToRefund}` : ''}`,
      },
    )
    // Idempotent creates replay their initial response, including a success
    // which the bank subsequently returned. Always read the current object.
    const refund = await stripe.refunds.retrieve(created.id)
    return await recordRefund(
      input.rsvpId,
      input.stripePaymentIntentId,
      input.amountCents,
      refund,
      existingRefundId,
      createdAt,
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Stripe refund failed.'
    console.error(`[stripe-refund] failed for rsvp ${input.rsvpId}:`, message)
    return { attempted: true, refunded: false, refundId: input.existingRefundId, error: message }
  }
}

/** Retrieve Stripe's current state so reordered webhook deliveries cannot regress it. */
export async function syncRsvpStripeRefund(refundId: string): Promise<void> {
  // If another request reconciles the same attempt during retrieval, read again
  // rather than acknowledge a bank failure without persisting its current state.
  for (let attempt = 0; attempt < 3; attempt++) {
    const observedAt = new Date()
    const refund = await stripe.refunds.retrieve(refundId)
    const intentId = paymentIntentId(refund)
    if (!intentId) return
    const rsvp = await prisma.eventRsvp.findFirst({
      where: {
        stripePaymentIntentId: intentId,
        OR: [{ stripeRefundId: refundId }, { refundRequestedAt: { not: null } }],
      },
      select: { id: true, amountCents: true, stripeRefundId: true },
    })
    if (!rsvp) return
    // A bank may return an earlier partial refund after the final refund settled.
    // Reconcile the current attempt and its cumulative balance for this payment.
    const currentRefund =
      rsvp.stripeRefundId && rsvp.stripeRefundId !== refundId
        ? await stripe.refunds.retrieve(rsvp.stripeRefundId)
        : refund
    const outcome = await recordRefund(
      rsvp.id,
      intentId,
      rsvp.amountCents,
      currentRefund,
      rsvp.stripeRefundId,
      observedAt,
    )
    if (!outcome.stale) return
  }
  throw new Error('Refund state changed during reconciliation. Please retry.')
}

/** Reconcile requested refunds, including pending attempts with an existing ID. */
export async function retryPendingRsvpRefunds(): Promise<number> {
  const pending = await prisma.eventRsvp.findMany({
    where: {
      status: { in: ['CANCELLED', 'EXPIRED'] },
      refundRequestedAt: { not: null },
      OR: [{ stripeRefundStatus: null }, { stripeRefundStatus: { not: 'succeeded' } }],
      stripePaymentIntentId: { not: null },
      amountCents: { gt: 0 },
    },
    // Checking oldest first prevents a repeatedly pending refund starving others.
    orderBy: [{ refundCheckedAt: { sort: 'asc', nulls: 'first' } }, { refundRequestedAt: 'asc' }],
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
