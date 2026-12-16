import type Stripe from 'stripe'
import { prisma } from '@/lib/prisma'
import { stripe } from '@/lib/stripe'
import { getStripeRefundProgress, type RefundOutcome } from '@/lib/stripe-refunds'

type RefundRequest = {
  checkoutSessionId: string
  stripePaymentIntentId: string
  amountCents: number
  stripeRefundId: string | null
  stripeRefundStatus: string | null
}

function outcome(row: Pick<RefundRequest, 'stripeRefundId' | 'stripeRefundStatus'>): RefundOutcome {
  return {
    attempted: true,
    refunded: row.stripeRefundStatus === 'succeeded',
    refundId: row.stripeRefundId,
    status: row.stripeRefundStatus,
  }
}

async function recordRefund(row: RefundRequest, refund: Stripe.Refund, observedAt: Date) {
  const progress = await getStripeRefundProgress(refund, row.amountCents, row.stripePaymentIntentId)
  const error = progress.fullyRefunded
    ? null
    : ['failed', 'canceled'].includes(progress.status ?? '')
      ? 'Stripe reported a failed refund. Review it in the Stripe Dashboard.'
      : progress.status === 'partial'
        ? 'The full refund has not completed.'
        : null
  const written = await prisma.unassignedCheckoutRefund.updateMany({
    where: {
      checkoutSessionId: row.checkoutSessionId,
      stripePaymentIntentId: row.stripePaymentIntentId,
      AND: [
        { OR: [{ stripeRefundId: row.stripeRefundId }, { stripeRefundId: refund.id }] },
        {
          OR: [
            ...(row.stripeRefundId !== refund.id ? [{ stripeRefundId: row.stripeRefundId }] : []),
            { checkedAt: null },
            { checkedAt: { lte: observedAt } },
          ],
        },
        ...((progress.aggregate && (progress.fullyRefunded || progress.status === 'partial')) ||
        ['failed', 'canceled'].includes(progress.status ?? '')
          ? []
          : [
              {
                OR: [
                  { stripeRefundId: { not: refund.id } },
                  { stripeRefundStatus: null },
                  {
                    stripeRefundStatus: {
                      notIn: progress.fullyRefunded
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
      stripeRefundStatus: progress.status,
      checkedAt: observedAt,
      refundedAt: progress.fullyRefunded ? new Date() : null,
      lastError: error,
    },
  })
  if (written.count !== 1) {
    const current = await prisma.unassignedCheckoutRefund.findUnique({
      where: { checkoutSessionId: row.checkoutSessionId },
    })
    if (!current) throw new Error('Refund request no longer exists.')
    return { ...outcome(current), stale: true, progress }
  }
  return {
    attempted: true,
    refunded: progress.fullyRefunded,
    refundId: refund.id,
    status: progress.status,
    ...(error ? { error } : {}),
    stale: false,
    progress,
  }
}

async function processRequest(row: RefundRequest): Promise<RefundOutcome> {
  const observedAt = new Date()
  try {
    // Rotate even provider timeouts to the back of the queue.
    const checked = await prisma.unassignedCheckoutRefund.updateMany({
      where: {
        checkoutSessionId: row.checkoutSessionId,
        OR: [{ checkedAt: null }, { checkedAt: { lte: observedAt } }],
      },
      data: { checkedAt: observedAt },
    })
    if (checked.count !== 1)
      return {
        attempted: false,
        refunded: false,
        refundId: row.stripeRefundId,
        error: 'Refund reconciliation is in progress.',
      }
    let remaining: number | undefined
    // Recover attempts created before the durable ledger existed, even after
    // Stripe has pruned their original idempotency response.
    const existing = row.stripeRefundId
      ? await stripe.refunds.retrieve(row.stripeRefundId)
      : (await stripe.refunds.list({ payment_intent: row.stripePaymentIntentId, limit: 100 }))
          .data[0]
    if (existing) {
      const result = await recordRefund(row, existing, observedAt)
      if (
        result.stale ||
        result.refunded ||
        result.status !== 'partial' ||
        result.progress.pendingCents > 0
      )
        return result
      // This durable request authorizes the full amount. Complete only the
      // unpaid balance of an earlier partial, sharing a key across retries.
      remaining = result.progress.remainingCents
      row = { ...row, stripeRefundId: existing.id, stripeRefundStatus: result.status }
    }
    const intent = await stripe.paymentIntents.retrieve(row.stripePaymentIntentId)
    const isConnect = Boolean(intent.transfer_data?.destination)
    const createObservedAt = new Date()
    const created = await stripe.refunds.create(
      {
        payment_intent: row.stripePaymentIntentId,
        reason: 'requested_by_customer',
        ...(remaining ? { amount: remaining } : {}),
        ...(isConnect ? { reverse_transfer: true, refund_application_fee: true } : {}),
      },
      {
        idempotencyKey: `unassigned-checkout-refund-${row.checkoutSessionId}${remaining ? `-remaining-${row.stripeRefundId}-${remaining}` : ''}`,
      },
    )
    // Stripe may return the cached initial response from an idempotent create.
    const current = await stripe.refunds.retrieve(created.id)
    return await recordRefund(row, current, createObservedAt)
  } catch (err) {
    const error = (err instanceof Error ? err.message : 'Refund reconciliation failed.').slice(
      0,
      500,
    )
    await prisma.unassignedCheckoutRefund.updateMany({
      where: {
        checkoutSessionId: row.checkoutSessionId,
        OR: [{ checkedAt: null }, { checkedAt: { lte: observedAt } }],
      },
      data: { lastError: error, checkedAt: observedAt },
    })
    return {
      attempted: true,
      refunded: false,
      refundId: row.stripeRefundId,
      status: row.stripeRefundStatus,
      error,
    }
  }
}

/** Persist refund authorization before making any provider call. No RSVP is
 * reassigned or updated when a superseded checkout eventually gets paid. */
export async function requestUnassignedCheckoutRefund(input: {
  checkoutSessionId: string
  stripePaymentIntentId: string
  amountCents: number
}): Promise<RefundOutcome> {
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0)
    throw new Error('Refund amount must be a positive integer.')
  const row = await prisma.unassignedCheckoutRefund.upsert({
    where: { checkoutSessionId: input.checkoutSessionId },
    create: input,
    update: {},
  })
  if (
    row.stripePaymentIntentId !== input.stripePaymentIntentId ||
    row.amountCents !== input.amountCents
  )
    throw new Error('Checkout refund does not match its original authorization.')
  return processRequest(row)
}

export async function syncUnassignedCheckoutRefund(refundId: string): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const observedAt = new Date()
    const trigger = await stripe.refunds.retrieve(refundId)
    const intentId =
      typeof trigger.payment_intent === 'string'
        ? trigger.payment_intent
        : trigger.payment_intent?.id
    if (!intentId) return
    const row = await prisma.unassignedCheckoutRefund.findFirst({
      where: { stripePaymentIntentId: intentId },
    })
    if (!row) return
    const current =
      row.stripeRefundId && row.stripeRefundId !== refundId
        ? await stripe.refunds.retrieve(row.stripeRefundId)
        : trigger
    const result = await recordRefund(row, current, observedAt)
    if (!result.stale) return
  }
  throw new Error('Unassigned refund changed during reconciliation. Please retry.')
}

export async function retryUnassignedCheckoutRefunds() {
  const rows = await prisma.unassignedCheckoutRefund.findMany({
    where: { OR: [{ stripeRefundStatus: null }, { stripeRefundStatus: { not: 'succeeded' } }] },
    orderBy: [{ checkedAt: { sort: 'asc', nulls: 'first' } }, { requestedAt: 'asc' }],
    take: 25,
  })
  const counts = { refunded: 0, pending: 0, failed: 0 }
  for (const row of rows) {
    const result = await processRequest(row)
    if (result.refunded) counts.refunded++
    else if (['failed', 'canceled'].includes(result.status ?? '')) counts.failed++
    else counts.pending++
  }
  return counts
}
