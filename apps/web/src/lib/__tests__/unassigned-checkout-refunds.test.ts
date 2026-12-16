// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  upsert: vi.fn(),
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  findMany: vi.fn(),
  updateMany: vi.fn(),
  retrieve: vi.fn(),
  create: vi.fn(),
  list: vi.fn(),
  intent: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    unassignedCheckoutRefund: {
      upsert: mocks.upsert,
      findUnique: mocks.findUnique,
      findFirst: mocks.findFirst,
      findMany: mocks.findMany,
      updateMany: mocks.updateMany,
    },
  },
}))
vi.mock('@/lib/stripe', () => ({
  stripe: {
    paymentIntents: { retrieve: mocks.intent },
    refunds: { retrieve: mocks.retrieve, create: mocks.create, list: mocks.list },
  },
}))
import {
  requestUnassignedCheckoutRefund,
  retryUnassignedCheckoutRefunds,
  syncUnassignedCheckoutRefund,
} from '@/lib/unassigned-checkout-refunds'

const input = { checkoutSessionId: 'cs-old', stripePaymentIntentId: 'pi-old', amountCents: 1800 }
const refund = { id: 're-old', payment_intent: 'pi-old', status: 'pending', amount: 1800 }
let row: any
function matches(where: Record<string, any>, record: any): boolean {
  return Object.entries(where).every(([key, value]) => {
    if (key === 'AND') return value.every((clause: any) => matches(clause, record))
    if (key === 'OR') return value.some((clause: any) => matches(clause, record))
    const actual = record[key]
    if (value && typeof value === 'object' && !(value instanceof Date)) {
      if ('not' in value) return actual != null && actual !== value.not
      if ('notIn' in value) return actual != null && !value.notIn.includes(actual)
      if ('lte' in value) return actual != null && actual <= value.lte
    }
    return actual === value
  })
}
function seed(values: Record<string, any> = {}) {
  row = {
    ...input,
    stripeRefundId: null,
    stripeRefundStatus: null,
    checkedAt: null,
    requestedAt: new Date(),
    refundedAt: null,
    lastError: null,
    ...values,
  }
}
beforeEach(() => {
  vi.resetAllMocks()
  row = null
  mocks.upsert.mockImplementation(async ({ create }) => {
    if (!row) seed(create)
    return { ...row }
  })
  mocks.findUnique.mockImplementation(async () => (row ? { ...row } : null))
  mocks.findFirst.mockImplementation(async ({ where }) =>
    row && matches(where, row) ? { ...row } : null,
  )
  mocks.findMany.mockImplementation(async () => (row ? [{ ...row }] : []))
  mocks.updateMany.mockImplementation(async ({ where, data }) => {
    if (!row || !matches(where, row)) return { count: 0 }
    Object.assign(row, data)
    return { count: 1 }
  })
  mocks.intent.mockResolvedValue({ transfer_data: null })
  mocks.create.mockResolvedValue({ ...refund })
  mocks.retrieve.mockResolvedValue({ ...refund })
  mocks.list.mockResolvedValue({ data: [], has_more: false })
})
afterEach(() => vi.restoreAllMocks())

describe('durable unassigned checkout refunds', () => {
  it('persists authorization before contacting Stripe and retains pending work', async () => {
    mocks.list.mockImplementation(async () => {
      expect(row).toMatchObject(input)
      return { data: [], has_more: false }
    })
    expect(await requestUnassignedCheckoutRefund(input)).toMatchObject({
      refunded: false,
      status: 'pending',
    })
    expect(row).toMatchObject({
      ...input,
      stripeRefundId: 're-old',
      stripeRefundStatus: 'pending',
      refundedAt: null,
    })
    expect(row.checkedAt).toBeInstanceOf(Date)
  })

  it('reads the current refund instead of trusting a cached pending create response', async () => {
    mocks.create.mockResolvedValue({ ...refund, status: 'pending' })
    mocks.retrieve.mockResolvedValue({ ...refund, status: 'succeeded' })
    expect(await requestUnassignedCheckoutRefund(input)).toMatchObject({
      refunded: true,
      status: 'succeeded',
    })
    expect(mocks.retrieve).toHaveBeenCalledWith('re-old')
    expect(row.refundedAt).toBeInstanceOf(Date)
  })

  it('recovers an existing Stripe refund after the old idempotency cache has expired', async () => {
    mocks.list.mockResolvedValue({ data: [{ ...refund, status: 'succeeded' }], has_more: false })
    expect(await requestUnassignedCheckoutRefund(input)).toMatchObject({
      refunded: true,
      refundId: 're-old',
    })
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it('uses the original create parameters and stable key for pre-deployment compatibility', async () => {
    await requestUnassignedCheckoutRefund(input)
    expect(mocks.create).toHaveBeenCalledWith(
      { payment_intent: 'pi-old', reason: 'requested_by_customer' },
      {
        idempotencyKey: 'unassigned-checkout-refund-cs-old',
      },
    )
  })

  it('recovers provider outages through the scheduled worker', async () => {
    mocks.create.mockRejectedValueOnce(new Error('Stripe unavailable'))
    expect(await requestUnassignedCheckoutRefund(input)).toMatchObject({
      refunded: false,
      error: 'Stripe unavailable',
    })
    expect(row.lastError).toBe('Stripe unavailable')
    expect(row.checkedAt).toBeInstanceOf(Date)
    mocks.retrieve.mockResolvedValue({ ...refund, status: 'succeeded' })
    expect(await retryUnassignedCheckoutRefunds()).toEqual({ refunded: 1, pending: 0, failed: 0 })
    expect(row.lastError).toBeNull()
  })

  it('records a bank failure after a previously completed refund without creating another attempt', async () => {
    seed({ stripeRefundId: 're-old', stripeRefundStatus: 'succeeded', refundedAt: new Date() })
    mocks.retrieve.mockResolvedValue({ ...refund, status: 'failed' })
    await syncUnassignedCheckoutRefund('re-old')
    expect(row).toMatchObject({ stripeRefundStatus: 'failed', refundedAt: null })
    expect(await retryUnassignedCheckoutRefunds()).toEqual({ refunded: 0, pending: 0, failed: 1 })
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it('recognizes dashboard replacements even when the tracked attempt failed', async () => {
    seed({ stripeRefundId: 're-failed', stripeRefundStatus: 'failed' })
    mocks.retrieve.mockImplementation(async (id) => ({
      ...refund,
      id,
      amount: 800,
      status: id === 're-failed' ? 'failed' : 'succeeded',
    }))
    mocks.list.mockResolvedValue({
      data: [
        { ...refund, id: 're-earlier', status: 'succeeded', amount: 1000 },
        { ...refund, id: 're-replacement', status: 'succeeded', amount: 800 },
      ],
      has_more: false,
    })
    await syncUnassignedCheckoutRefund('re-replacement')
    expect(row).toMatchObject({ stripeRefundId: 're-failed', stripeRefundStatus: 'succeeded' })
    expect(row.refundedAt).toBeInstanceOf(Date)
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it('completes only the outstanding amount of an authorized partial refund', async () => {
    seed({ stripeRefundId: 're-old', stripeRefundStatus: 'partial' })
    mocks.retrieve.mockImplementation(async (id) => ({
      ...refund,
      id,
      status: 'succeeded',
      amount: 900,
    }))
    mocks.create.mockResolvedValue({
      ...refund,
      id: 're-remainder',
      status: 'succeeded',
      amount: 900,
    })
    mocks.list.mockResolvedValueOnce({ data: [], has_more: false }).mockResolvedValueOnce({
      data: [{ ...refund, status: 'succeeded', amount: 900 }],
      has_more: false,
    })
    expect(await retryUnassignedCheckoutRefunds()).toEqual({ refunded: 1, pending: 0, failed: 0 })
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ amount: 900 }), {
      idempotencyKey: 'unassigned-checkout-refund-cs-old-remaining-re-old-900',
    })
  })

  it('leaves an authorized partial alone while the rest is already processing', async () => {
    seed({ stripeRefundId: 're-old', stripeRefundStatus: 'partial' })
    mocks.retrieve.mockResolvedValue({ ...refund, status: 'succeeded', amount: 900 })
    mocks.list.mockResolvedValue({
      data: [{ ...refund, id: 're-pending', amount: 900 }],
      has_more: false,
    })
    expect(await retryUnassignedCheckoutRefunds()).toEqual({ refunded: 0, pending: 1, failed: 0 })
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it('does not change a newer attempt when an old failure event finishes later', async () => {
    seed({ stripeRefundId: 're-old', stripeRefundStatus: 'pending' })
    mocks.retrieve.mockImplementation(async (id) => ({
      ...refund,
      id,
      status: id === 're-old' ? 'failed' : 'pending',
    }))
    mocks.findFirst.mockImplementationOnce(async () => {
      const previous = { ...row }
      row.stripeRefundId = 're-new'
      row.stripeRefundStatus = 'pending'
      row.checkedAt = new Date()
      return previous
    })
    await syncUnassignedCheckoutRefund('re-old')
    expect(row).toMatchObject({ stripeRefundId: 're-new', stripeRefundStatus: 'pending' })
  })

  it('ignores refunds which have no authorized unassigned request', async () => {
    await syncUnassignedCheckoutRefund('re-old')
    expect(row).toBeNull()
    expect(mocks.create).not.toHaveBeenCalled()
    expect(mocks.updateMany).not.toHaveBeenCalled()
  })

  it('rejects a different payment or amount for an already-authorized checkout', async () => {
    seed()
    await expect(
      requestUnassignedCheckoutRefund({ ...input, stripePaymentIntentId: 'pi-other' }),
    ).rejects.toThrow('does not match')
    expect(mocks.create).not.toHaveBeenCalled()
    expect(mocks.list).not.toHaveBeenCalled()
  })

  it('rotates reconciliation by last attempt instead of repeatedly selecting the first failure', async () => {
    await retryUnassignedCheckoutRefunds()
    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ checkedAt: { sort: 'asc', nulls: 'first' } }, { requestedAt: 'asc' }],
      }),
    )
  })
})
