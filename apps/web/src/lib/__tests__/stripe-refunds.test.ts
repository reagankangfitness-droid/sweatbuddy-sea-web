// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  findMany: vi.fn(),
  updateMany: vi.fn(),
  retrieveRefund: vi.fn(),
  listRefunds: vi.fn(),
  createRefund: vi.fn(),
  retrieveIntent: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    eventRsvp: {
      findUnique: mocks.findUnique,
      findFirst: mocks.findFirst,
      findMany: mocks.findMany,
      updateMany: mocks.updateMany,
    },
  },
}))
vi.mock('@/lib/stripe', () => ({
  stripe: {
    refunds: {
      retrieve: mocks.retrieveRefund,
      create: mocks.createRefund,
      list: mocks.listRefunds,
    },
    paymentIntents: { retrieve: mocks.retrieveIntent },
  },
}))
import {
  issueRsvpStripeRefund,
  retryPendingRsvpRefunds,
  syncRsvpStripeRefund,
} from '@/lib/stripe-refunds'

const input = {
  rsvpId: 'rsvp-1',
  amountCents: 1800,
  stripePaymentIntentId: 'pi-1',
  existingRefundId: null as string | null,
}
const refund = { id: 're-1', payment_intent: 'pi-1', amount: 1800, status: 'pending' }
let state: {
  stripeRefundId: string | null
  stripeRefundStatus: string | null
  stripePaymentIntentId: string
  refundedAt: Date | null
  refundCheckedAt: Date | null
  refundRequestedAt: Date | null
}

// Model Prisma's filters in the stateful provider-race tests below.
function matches(where: Record<string, any>, row: Record<string, any>): boolean {
  return Object.entries(where).every(([key, value]) => {
    if (key === 'AND') return value.every((clause: any) => matches(clause, row))
    if (key === 'OR') return value.some((clause: any) => matches(clause, row))
    const actual = row[key]
    if (value && typeof value === 'object' && !(value instanceof Date)) {
      if ('not' in value) return actual != null && actual !== value.not
      if ('notIn' in value) return actual != null && !value.notIn.includes(actual)
      if ('lte' in value) return actual != null && actual <= value.lte
    }
    return actual === value
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('STRIPE_SECRET_KEY', 'local-mock-only')
  state = {
    stripeRefundId: null,
    stripeRefundStatus: null,
    stripePaymentIntentId: 'pi-1',
    refundedAt: null,
    refundCheckedAt: null,
    refundRequestedAt: new Date(),
  }
  mocks.findUnique.mockImplementation(async () => ({ ...state }))
  mocks.findFirst.mockImplementation(async ({ where }) => {
    const row = { id: 'rsvp-1', amountCents: 1800, ...state }
    return matches(where, row) ? row : null
  })
  mocks.findMany.mockResolvedValue([{ id: 'rsvp-1', amountCents: 1800, ...state }])
  mocks.updateMany.mockImplementation(async ({ where, data }) => {
    if (!matches(where, { id: 'rsvp-1', ...state })) return { count: 0 }
    Object.assign(state, data)
    return { count: 1 }
  })
  mocks.retrieveIntent.mockResolvedValue({ transfer_data: null })
  mocks.createRefund.mockResolvedValue({ ...refund })
  mocks.retrieveRefund.mockImplementation(async (id) => {
    const lastCreate = mocks.createRefund.mock.results.at(-1)
    const created = lastCreate?.type === 'return' ? await lastCreate.value : null
    return created?.id === id ? created : { ...refund, id }
  })
  mocks.listRefunds.mockResolvedValue({ data: [], has_more: false })
})
afterEach(() => vi.unstubAllEnvs())

describe('refund lifecycle', () => {
  it('keeps a newly pending refund pending without recording a completion date', async () => {
    expect(await issueRsvpStripeRefund(input)).toMatchObject({
      refunded: false,
      refundId: 're-1',
      status: 'pending',
    })
    expect(state).toMatchObject({
      stripeRefundId: 're-1',
      stripeRefundStatus: 'pending',
      refundedAt: null,
    })
  })

  it('reconciles a stored pending refund rather than creating another one', async () => {
    state.stripeRefundId = 're-1'
    state.stripeRefundStatus = 'pending'
    mocks.retrieveRefund.mockResolvedValue({ ...refund, status: 'succeeded' })
    expect(await issueRsvpStripeRefund({ ...input, existingRefundId: 're-1' })).toMatchObject({
      refunded: true,
      status: 'succeeded',
    })
    expect(state.refundedAt).toBeInstanceOf(Date)
    expect(mocks.createRefund).not.toHaveBeenCalled()
  })

  it('does not repeatedly create refunds after a terminal failure during scheduled checks', async () => {
    state.stripeRefundId = 're-1'
    mocks.retrieveRefund.mockResolvedValue({ ...refund, status: 'failed' })
    expect(await issueRsvpStripeRefund(input)).toMatchObject({ refunded: false, status: 'failed' })
    expect(mocks.createRefund).not.toHaveBeenCalled()
  })

  it('uses a distinct, stable key for an explicitly requested retry after failure', async () => {
    state.stripeRefundId = 're-1'
    mocks.retrieveRefund.mockImplementation(async (id) => ({
      ...refund,
      id,
      status: id === 're-1' ? 'failed' : 'succeeded',
    }))
    mocks.createRefund.mockResolvedValue({ ...refund, id: 're-2', status: 'succeeded' })
    expect(await issueRsvpStripeRefund({ ...input, retryFailed: true })).toMatchObject({
      refunded: true,
      refundId: 're-2',
    })
    expect(mocks.createRefund).toHaveBeenCalledWith(expect.anything(), {
      idempotencyKey: 'rsvp-refund-pi-1-retry-re-1',
    })
  })

  it('does not claim a partial external refund completed the full refund', async () => {
    mocks.retrieveRefund.mockImplementation(async (id) => ({
      ...refund,
      id,
      status: 'succeeded',
      amount: 900,
    }))
    await syncRsvpStripeRefund('re-1')
    expect(state).toMatchObject({ stripeRefundStatus: 'partial', refundedAt: null })
  })

  it('counts successful refunds across every page without double-counting the current refund', async () => {
    state.stripeRefundId = 're-1'
    mocks.retrieveRefund.mockResolvedValue({ ...refund, status: 'succeeded', amount: 900 })
    mocks.listRefunds
      .mockResolvedValueOnce({
        data: [{ ...refund, status: 'succeeded', amount: 900 }],
        has_more: true,
      })
      .mockResolvedValueOnce({
        data: [{ ...refund, id: 're-earlier', status: 'succeeded', amount: 900 }],
        has_more: false,
      })
    expect(await issueRsvpStripeRefund(input)).toMatchObject({
      refunded: true,
      status: 'succeeded',
    })
    expect(mocks.listRefunds).toHaveBeenNthCalledWith(2, {
      payment_intent: 'pi-1',
      limit: 100,
      starting_after: 're-1',
    })
    expect(mocks.createRefund).not.toHaveBeenCalled()
  })

  it('does not count pending, failed or cancelled refunds as returned money', async () => {
    mocks.retrieveRefund.mockResolvedValue({ ...refund, status: 'succeeded', amount: 900 })
    mocks.listRefunds.mockResolvedValue({
      data: [
        { ...refund, id: 're-pending', status: 'pending', amount: 900 },
        { ...refund, id: 're-failed', status: 'failed', amount: 900 },
        { ...refund, id: 're-cancelled', status: 'canceled', amount: 900 },
      ],
      has_more: false,
    })
    await syncRsvpStripeRefund('re-1')
    expect(state).toMatchObject({ stripeRefundStatus: 'partial', refundedAt: null })
  })

  it('completes an authorized partial refund with exactly the outstanding amount on explicit retry', async () => {
    state.stripeRefundId = 're-1'
    mocks.retrieveRefund.mockImplementation(async (id) => ({
      ...refund,
      id,
      status: 'succeeded',
      amount: 900,
    }))
    mocks.createRefund.mockResolvedValue({
      ...refund,
      id: 're-2',
      status: 'succeeded',
      amount: 900,
    })
    mocks.listRefunds.mockResolvedValueOnce({ data: [], has_more: false }).mockResolvedValueOnce({
      data: [{ ...refund, id: 're-1', status: 'succeeded', amount: 900 }],
      has_more: false,
    })
    expect(await issueRsvpStripeRefund({ ...input, retryFailed: true })).toMatchObject({
      refunded: true,
      refundId: 're-2',
    })
    expect(mocks.createRefund).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 900, payment_intent: 'pi-1' }),
      {
        idempotencyKey: 'rsvp-refund-pi-1-retry-re-1-remaining-900',
      },
    )
  })

  it('does not create another refund while the outstanding balance is already processing', async () => {
    state.stripeRefundId = 're-1'
    mocks.retrieveRefund.mockResolvedValue({ ...refund, status: 'succeeded', amount: 900 })
    mocks.listRefunds.mockResolvedValue({
      data: [{ ...refund, id: 're-pending', status: 'requires_action', amount: 900 }],
      has_more: false,
    })
    expect(await issueRsvpStripeRefund({ ...input, retryFailed: true })).toMatchObject({
      refunded: false,
      status: 'partial',
    })
    expect(mocks.createRefund).not.toHaveBeenCalled()
  })

  it('avoids refund-list calls when one successful refund covers the whole amount', async () => {
    state.stripeRefundId = 're-1'
    mocks.retrieveRefund.mockResolvedValue({ ...refund, status: 'succeeded' })
    expect(await issueRsvpStripeRefund(input)).toMatchObject({ refunded: true })
    expect(mocks.listRefunds).not.toHaveBeenCalled()
  })

  it('retrieves a cached successful create before recording money which the bank later returned', async () => {
    mocks.createRefund.mockResolvedValue({ ...refund, status: 'succeeded' })
    mocks.retrieveRefund.mockResolvedValue({ ...refund, status: 'failed' })
    expect(await issueRsvpStripeRefund(input)).toMatchObject({ refunded: false, status: 'failed' })
    expect(state.refundedAt).toBeNull()
    expect(mocks.retrieveRefund).toHaveBeenCalledWith('re-1')
  })

  it('recovers an existing fully refunded payment without recreating after cache expiry', async () => {
    mocks.listRefunds.mockResolvedValue({
      data: [{ ...refund, status: 'succeeded' }],
      has_more: false,
    })
    expect(await issueRsvpStripeRefund(input)).toMatchObject({ refunded: true, refundId: 're-1' })
    expect(mocks.createRefund).not.toHaveBeenCalled()
  })

  it('recognizes successful dashboard replacement refunds while the tracked attempt has failed', async () => {
    state.stripeRefundId = 're-failed'
    state.stripeRefundStatus = 'failed'
    mocks.retrieveRefund.mockImplementation(async (id) => ({
      ...refund,
      id,
      amount: 800,
      status: id === 're-failed' ? 'failed' : 'succeeded',
    }))
    mocks.listRefunds.mockResolvedValue({
      data: [
        { ...refund, id: 're-earlier', amount: 1000, status: 'succeeded' },
        { ...refund, id: 're-replacement', amount: 800, status: 'succeeded' },
      ],
      has_more: false,
    })
    await syncRsvpStripeRefund('re-replacement')
    expect(state).toMatchObject({ stripeRefundId: 're-failed', stripeRefundStatus: 'succeeded' })
    expect(state.refundedAt).toBeInstanceOf(Date)
    expect(mocks.createRefund).not.toHaveBeenCalled()
  })

  it('retrieves the current refund for webhook deliveries instead of trusting stale event data', async () => {
    mocks.retrieveRefund.mockResolvedValue({ ...refund, status: 'succeeded' })
    await syncRsvpStripeRefund('re-1')
    expect(mocks.retrieveRefund).toHaveBeenCalledWith('re-1')
    expect(state.stripeRefundStatus).toBe('succeeded')
  })

  it('clears a previously succeeded refund when the bank later reports failure', async () => {
    state.stripeRefundId = 're-1'
    state.stripeRefundStatus = 'succeeded'
    state.refundedAt = new Date('2026-12-15T12:00:00Z')
    mocks.retrieveRefund.mockResolvedValue({ ...refund, status: 'failed' })
    await syncRsvpStripeRefund('re-1')
    expect(state).toMatchObject({
      stripeRefundId: 're-1',
      stripeRefundStatus: 'failed',
      refundedAt: null,
    })
  })

  it('rechecks a stored successful ID on an explicit refund action', async () => {
    state.stripeRefundId = 're-1'
    state.stripeRefundStatus = 'succeeded'
    mocks.retrieveRefund.mockResolvedValue({ ...refund, status: 'failed' })
    expect(await issueRsvpStripeRefund(input)).toMatchObject({ refunded: false, status: 'failed' })
    expect(mocks.retrieveRefund).toHaveBeenCalledWith('re-1')
    expect(mocks.createRefund).not.toHaveBeenCalled()
  })

  it('does not let an older successful provider response erase a newer bank failure', async () => {
    state.stripeRefundId = 're-1'
    state.stripeRefundStatus = 'pending'
    mocks.retrieveRefund.mockImplementation(async () => {
      state.stripeRefundStatus = 'failed'
      state.refundCheckedAt = new Date(Date.now() + 1000)
      return { ...refund, status: 'succeeded' }
    })
    expect(await issueRsvpStripeRefund(input)).toMatchObject({ refunded: false, status: 'failed' })
    expect(state.refundedAt).toBeNull()
  })

  it('does not replace a newer retry when an old failure webhook finishes later', async () => {
    state.stripeRefundId = 're-1'
    state.stripeRefundStatus = 'succeeded'
    mocks.retrieveRefund.mockImplementation(async (id) => ({
      ...refund,
      id,
      status: id === 're-1' ? 'failed' : 'pending',
    }))
    mocks.findFirst.mockImplementationOnce(async () => {
      const previous = { id: 'rsvp-1', amountCents: 1800, ...state }
      state.stripeRefundId = 're-2'
      state.stripeRefundStatus = 'pending'
      state.refundCheckedAt = new Date()
      return previous
    })
    await syncRsvpStripeRefund('re-1')
    expect(state).toMatchObject({ stripeRefundId: 're-2', stripeRefundStatus: 'pending' })
  })

  it('rechecks cumulative completion when an earlier partial refund is returned by the bank', async () => {
    state.stripeRefundId = 're-2'
    state.stripeRefundStatus = 'succeeded'
    state.refundedAt = new Date()
    mocks.retrieveRefund.mockImplementation(async (id) => ({
      ...refund,
      id,
      amount: 900,
      status: id === 're-1' ? 'failed' : 'succeeded',
    }))
    mocks.listRefunds.mockResolvedValue({
      data: [{ ...refund, id: 're-1', amount: 900, status: 'failed' }],
      has_more: false,
    })
    await syncRsvpStripeRefund('re-1')
    expect(state).toMatchObject({
      stripeRefundId: 're-2',
      stripeRefundStatus: 'partial',
      refundedAt: null,
    })
  })

  it('preserves a concurrently recorded success when a stale pending response loses its update', async () => {
    mocks.updateMany.mockImplementation(async ({ data }) => {
      if (!('stripeRefundStatus' in data)) return { count: 1 }
      state.stripeRefundId = 're-1'
      state.stripeRefundStatus = 'succeeded'
      return { count: 0 }
    })
    expect(await issueRsvpStripeRefund(input)).toMatchObject({
      refunded: true,
      status: 'succeeded',
    })
    expect(
      mocks.updateMany.mock.calls.find(([arg]) => arg.data.stripeRefundStatus)?.[0].where.AND,
    ).toContainEqual({
      OR: [
        { stripeRefundId: { not: 're-1' } },
        { stripeRefundStatus: null },
        { stripeRefundStatus: { notIn: ['succeeded', 'failed', 'canceled'] } },
      ],
    })
  })

  it('includes pending IDs in scheduled reconciliation and rotates checks by last checked time', async () => {
    await retryPendingRsvpRefunds()
    const query = mocks.findMany.mock.calls[0][0]
    expect(query.where).not.toHaveProperty('stripeRefundId')
    expect(query.where.OR).toContainEqual({ stripeRefundStatus: { not: 'succeeded' } })
    expect(query.orderBy[0]).toHaveProperty('refundCheckedAt')
  })

  it('records the check before a provider timeout so failed rows do not starve the queue', async () => {
    mocks.retrieveIntent.mockImplementation(async () => {
      expect(mocks.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: { refundCheckedAt: expect.any(Date) } }),
      )
      throw new Error('Provider timed out')
    })
    expect(await issueRsvpStripeRefund(input)).toMatchObject({
      refunded: false,
      error: 'Provider timed out',
    })
    expect(mocks.createRefund).not.toHaveBeenCalled()
  })

  it('does not write a refund onto a reservation for a different payment', async () => {
    state.stripePaymentIntentId = 'pi-other'
    expect(await issueRsvpStripeRefund(input)).toMatchObject({ refunded: false, attempted: false })
    expect(mocks.createRefund).not.toHaveBeenCalled()
    expect(mocks.updateMany).not.toHaveBeenCalled()
  })
})
