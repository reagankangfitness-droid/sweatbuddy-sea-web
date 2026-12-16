// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  upsert: vi.fn(),
  updateDelivery: vi.fn(),
  query: vi.fn(),
  findRsvps: vi.fn(),
  updateRsvp: vi.fn(),
  count: vi.fn(),
  reminder: vi.fn(),
  cancellation: vi.fn(),
  retrieve: vi.fn(),
  expire: vi.fn(),
  refund: vi.fn(),
  findCancelledEvents: vi.fn(),
  getCancelledEvent: vi.fn(),
  updateManyRsvps: vi.fn(),
  transaction: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    $queryRaw: mocks.query,
    $transaction: mocks.transaction,
    hostedEvent: { findMany: mocks.findCancelledEvents, findUnique: mocks.getCancelledEvent },
    eventEmailDelivery: { upsert: mocks.upsert, updateMany: mocks.updateDelivery },
    eventRsvp: {
      findMany: mocks.findRsvps,
      update: mocks.updateRsvp,
      updateMany: mocks.updateManyRsvps,
      count: mocks.count,
    },
  },
}))
vi.mock('@/lib/stripe', () => ({
  stripe: { checkout: { sessions: { retrieve: mocks.retrieve, expire: mocks.expire } } },
}))
vi.mock('@/lib/stripe-refunds', () => ({ issueRsvpStripeRefund: mocks.refund }))
vi.mock('@/lib/event-ticket-email', () => ({
  sendEventReminder24hEmail: mocks.reminder,
  sendEventCancelledEmail: mocks.cancellation,
}))

import {
  deliverEventEmail,
  processEventCancellation,
  processEventReminders,
  reconcileLegacyEventCancellations,
} from '@/lib/hosted-event-operations'

const now = new Date('2026-12-15T12:00:00Z')
const startsAt = new Date('2026-12-16T12:00:00Z')
const payload = {
  to: 'guest@example.invalid',
  attendeeName: 'Guest',
  eventTitle: 'Run',
  hostName: 'Host',
  startsAt: startsAt.toISOString(),
  endsAt: null,
  locationName: 'Park',
  locationUrl: null,
  groupLabel: null,
  ticketCode: 'SB-TEST',
  ticketUrl: 'https://example.invalid/pass',
  refundRequested: false,
}
const input = { rsvpId: 'rsvp-1', kind: 'REMINDER24H' as const, version: startsAt, payload }
type Delivery = {
  id: string
  payload: typeof payload
  sentAt: Date | null
  claimedAt: Date | null
  claimToken: string | null
}
let deliveries: Map<string, Delivery>

beforeEach(() => {
  vi.resetAllMocks()
  deliveries = new Map()
  mocks.upsert.mockImplementation(async ({ where, create }) => {
    const key = JSON.stringify(where)
    if (!deliveries.has(key))
      deliveries.set(key, {
        id: `delivery-${deliveries.size}`,
        payload: create.payload,
        sentAt: null,
        claimedAt: null,
        claimToken: null,
      })
    return { ...deliveries.get(key)! }
  })
  mocks.updateDelivery.mockImplementation(async ({ where, data }) => {
    const row = [...deliveries.values()].find((d) => d.id === where.id)!
    if (row.sentAt || (where.claimToken && row.claimToken !== where.claimToken)) return { count: 0 }
    if (where.OR && row.claimedAt && row.claimedAt > where.OR[1].claimedAt.lte) return { count: 0 }
    Object.assign(row, data)
    return { count: 1 }
  })
  mocks.reminder.mockResolvedValue(true)
  mocks.cancellation.mockResolvedValue(true)
  mocks.query.mockResolvedValue([])
  mocks.findRsvps.mockResolvedValue([])
  mocks.count.mockResolvedValue(0)
  mocks.transaction.mockImplementation(async (work) =>
    work({
      $queryRaw: mocks.query,
      hostedEvent: { findUnique: mocks.getCancelledEvent },
      eventRsvp: { updateMany: mocks.updateManyRsvps },
    }),
  )
})

describe('durable event email delivery', () => {
  it('retries failures with the original payload and provider key, then suppresses later sends', async () => {
    mocks.reminder.mockResolvedValueOnce(false)
    expect(await deliverEventEmail(input, now)).toBe(false)
    expect([...deliveries.values()][0].sentAt).toBeNull()
    expect(
      await deliverEventEmail(
        { ...input, payload: { ...payload, eventTitle: 'Edited while retrying' } },
        now,
      ),
    ).toBe(true)
    expect(await deliverEventEmail(input, now)).toBe(false)
    expect(mocks.reminder).toHaveBeenCalledTimes(2)
    expect(mocks.reminder.mock.calls[1][0]).toEqual(mocks.reminder.mock.calls[0][0])
    expect(mocks.reminder.mock.calls[1][0].eventTitle).toBe('Run')
  })

  it('prevents overlapping workers from sending the same recipient twice', async () => {
    let accept!: (value: boolean) => void
    let sending!: () => void
    const started = new Promise<void>((resolve) => {
      sending = resolve
    })
    mocks.reminder.mockImplementation(() => {
      sending()
      return new Promise<boolean>((resolve) => {
        accept = resolve
      })
    })
    const first = deliverEventEmail(input, now)
    await started
    expect(await deliverEventEmail(input, now)).toBe(false)
    accept(true)
    expect(await first).toBe(true)
    expect(mocks.reminder).toHaveBeenCalledTimes(1)
  })

  it('reclaims work left by a terminated worker after the lease expires', async () => {
    mocks.reminder.mockRejectedValueOnce(new Error('Temporary provider failure'))
    await deliverEventEmail(input, now)
    const row = [...deliveries.values()][0]
    row.claimedAt = new Date(now.getTime() - 6 * 60_000)
    row.claimToken = 'terminated-worker'
    expect(await deliverEventEmail(input, now)).toBe(true)
    expect(row.sentAt).toBeInstanceOf(Date)
  })

  it('uses separate deliveries for different attendees and rescheduled event dates', async () => {
    await deliverEventEmail(input, now)
    await deliverEventEmail({ ...input, rsvpId: 'late-guest' }, now)
    await deliverEventEmail(
      { ...input, version: new Date(startsAt.getTime() + 24 * 60 * 60_000) },
      now,
    )
    expect(mocks.reminder).toHaveBeenCalledTimes(3)
    expect(new Set(mocks.reminder.mock.calls.map(([email]) => email.idempotencyKey)).size).toBe(3)
  })

  it('includes late registrants even when the former event-level reminder flag is set', async () => {
    mocks.query.mockResolvedValue([{ id: 'late-guest' }])
    mocks.findRsvps.mockResolvedValue([
      {
        id: 'late-guest',
        hostedEventId: 'event-1',
        name: 'Guest',
        email: payload.to,
        ticketCode: 'SB-LATE',
        refundRequestedAt: null,
        hostedEvent: {
          id: 'event-1',
          slug: 'run',
          title: 'Run',
          startsAt,
          endsAt: null,
          locationName: 'Park',
          reminder24hSentAt: now,
          host: { name: 'Host' },
        },
      },
    ])
    const result = await processEventReminders('https://example.invalid', now)
    expect(result).toEqual({ remindedEvents: 1, reminderEmailsSent: 1 })
    expect(mocks.reminder).toHaveBeenCalledWith(expect.objectContaining({ ticketCode: 'SB-LATE' }))
  })
})

describe('cancellation follow-up', () => {
  it('recovers cancellations accepted by an old deployment after migration', async () => {
    const rows = [
      {
        status: 'CONFIRMED',
        amountCents: 1000,
        stripePaymentIntentId: 'pi_paid',
        refundRequestedAt: null,
      },
      {
        status: 'PENDING_PAYMENT',
        amountCents: 1000,
        stripePaymentIntentId: null,
        refundRequestedAt: null,
      },
      {
        status: 'CANCELLED',
        amountCents: 1000,
        stripePaymentIntentId: 'pi_no_refund',
        refundRequestedAt: null,
      },
    ]
    mocks.findCancelledEvents.mockResolvedValue([{ id: 'event-1' }])
    mocks.getCancelledEvent.mockResolvedValue({ status: 'CANCELLED', updatedAt: now })
    mocks.updateManyRsvps.mockImplementation(async ({ where, data }) => {
      const eligible = rows.filter(
        (row) =>
          where.status.in.includes(row.status) &&
          (!where.amountCents || row.amountCents > 0) &&
          (!where.stripePaymentIntentId || row.stripePaymentIntentId !== null) &&
          (where.refundRequestedAt !== null || row.refundRequestedAt === null),
      )
      eligible.forEach((row) => Object.assign(row, data))
      return { count: eligible.length }
    })
    expect(await reconcileLegacyEventCancellations(now)).toBe(2)
    expect(rows[0]).toMatchObject({
      status: 'CANCELLED',
      refundRequestedAt: now,
      cancellationReason: 'EVENT_CANCELLED',
    })
    expect(rows[1]).toMatchObject({
      status: 'CANCELLED',
      refundRequestedAt: null,
      cancellationReason: 'EVENT_CANCELLED',
    })
    expect(rows[2]).toEqual({
      status: 'CANCELLED',
      amountCents: 1000,
      stripePaymentIntentId: 'pi_no_refund',
      refundRequestedAt: null,
    })
  })

  it('rechecks event status under the lock before authorizing recovery', async () => {
    mocks.findCancelledEvents.mockResolvedValue([{ id: 'event-1' }])
    mocks.getCancelledEvent.mockResolvedValue({ status: 'PUBLISHED', updatedAt: now })
    expect(await reconcileLegacyEventCancellations(now)).toBe(0)
    expect(mocks.updateManyRsvps).not.toHaveBeenCalled()
  })

  it('keeps checkout cleanup retryable after a Stripe failure', async () => {
    mocks.findRsvps.mockImplementation(async ({ where }) =>
      where.checkoutClosedAt === null ? [{ id: 'rsvp-1', stripeCheckoutSessionId: 'cs_test' }] : [],
    )
    mocks.retrieve
      .mockRejectedValueOnce(new Error('Temporary Stripe failure'))
      .mockResolvedValue({ id: 'cs_test', status: 'open' })
    mocks.query.mockResolvedValue([{ count: 0 }])
    // No notice candidates in this scenario, only the final count query.
    mocks.query.mockImplementation(async (parts) =>
      parts.join('').includes('COUNT(*)') ? [{ count: 0 }] : [],
    )
    await processEventCancellation('event-1', 'https://example.invalid', false)
    expect(mocks.updateRsvp).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: { checkoutClosedAt: expect.any(Date) } }),
    )
    expect(mocks.updateRsvp).toHaveBeenCalledWith(
      expect.objectContaining({ data: { checkoutCleanupAttemptedAt: expect.any(Date) } }),
    )
    await processEventCancellation('event-1', 'https://example.invalid', false)
    expect(mocks.expire).toHaveBeenCalledWith('cs_test')
    expect(mocks.updateRsvp).toHaveBeenCalledWith(
      expect.objectContaining({ data: { checkoutClosedAt: expect.any(Date) } }),
    )
  })

  it('uses a retryable, separate cancellation email', async () => {
    mocks.cancellation.mockResolvedValueOnce(false)
    const cancellationInput = { ...input, kind: 'CANCELLATION' as const, version: now }
    expect(await deliverEventEmail(cancellationInput, now)).toBe(false)
    expect(await deliverEventEmail(cancellationInput, now)).toBe(true)
    expect(mocks.reminder).not.toHaveBeenCalled()
    expect(mocks.cancellation.mock.calls[0][0].idempotencyKey).toBe(
      mocks.cancellation.mock.calls[1][0].idempotencyKey,
    )
  })
})

it('schedules existing authenticated handlers at Hobby-compatible intervals', () => {
  const root = path.resolve(__dirname, '../../../../..')
  const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'))
  for (const schedule of Object.values(config.schedules) as Array<{ path: string; requestMethod: string; jitter: number }>) {
    expect(fs.existsSync(path.join(root, 'apps/web/src/app', schedule.path, 'route.ts'))).toBe(true)
    expect(schedule.requestMethod).toBe('GET')
    expect(schedule.jitter).toBe(15)
  }
  expect(config.crons).toBeUndefined()
  expect(config.schedules['host-ops']).toMatchObject({ path: '/api/cron/host-ops', schedule: '*/15 * * * *' })
  const appConfig = JSON.parse(fs.readFileSync(path.join(root, 'apps/web/vercel.json'), 'utf8'))
  expect(appConfig.schedules).toEqual(config.schedules)
  expect(appConfig.crons).toBeUndefined()
})
