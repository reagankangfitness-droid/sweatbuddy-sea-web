// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  lock: vi.fn(),
  event: vi.fn(),
  updateEvent: vi.fn(),
  rsvp: vi.fn(),
  updateRsvp: vi.fn(),
  updateRsvps: vi.fn(),
  host: vi.fn(),
  processCancellation: vi.fn(),
  refund: vi.fn(),
  expire: vi.fn(),
  count: vi.fn(),
  notify: vi.fn(),
  checkoutExpire: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: mocks.transaction,
    hostedEvent: { findUnique: mocks.event },
  },
}))
vi.mock('@/lib/host-auth', () => ({ getCurrentHost: mocks.host }))
vi.mock('@/lib/community-ownership', () => ({ hasApprovedCommunityOwnership: vi.fn() }))
vi.mock('@/lib/hosted-events', () => ({
  DEFAULT_WAIVER_TEXT: 'Waiver',
  getAppBaseUrl: () => 'https://audit.invalid',
  parseEventGroupBuckets: (value: unknown) => value || [],
  sanitizeCoverImageUrl: () => null,
  PENDING_HOLD_MS: 900_000,
  computeCancelCutoffState: () => ({ isPastCutoff: true }),
}))
vi.mock('@/lib/hosted-event-operations', () => ({
  processEventCancellation: mocks.processCancellation,
}))
vi.mock('@/lib/hosted-event-waitlist', () => ({
  expireStaleHoldsTx: mocks.expire,
  countActiveSpotsTx: mocks.count,
  notifyPromotedAttendees: mocks.notify,
  promoteWaitlistInTx: async () => [],
}))
vi.mock('@/lib/stripe-refunds', () => ({ issueRsvpStripeRefund: mocks.refund }))
vi.mock('@/lib/stripe', () => ({
  stripe: { checkout: { sessions: { expire: mocks.checkoutExpire } } },
}))
vi.mock('@/lib/rate-limit', () => ({ checkApiRateLimit: async () => null }))

import { PATCH } from '@/app/api/host/events/[id]/route'
import { POST as cancel } from '@/app/api/events/[slug]/rsvp/[ticketCode]/cancel/route'
import { POST as promote } from '@/app/api/host/events/[id]/rsvps/[rsvpId]/promote/route'

const now = new Date('2026-12-15T12:00:00Z')
let event: any
let reservations: any[]
let inTransaction = false
beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers()
  vi.setSystemTime(now)
  event = {
    id: 'event-1',
    hostId: 'host-1',
    title: 'Session',
    slug: 'session',
    status: 'PUBLISHED',
    startsAt: new Date('2027-01-15T12:00:00Z'),
    endsAt: null,
    priceCents: 1800,
    capacity: 1,
    groupBuckets: [],
    cancelCutoffHours: 24,
    host: { name: 'Host', clubName: null },
  }
  reservations = [
    {
      id: 'paid',
      hostedEventId: event.id,
      ticketCode: 'SB-PAID',
      status: 'CONFIRMED',
      amountCents: 1800,
      stripePaymentIntentId: 'pi-1',
      stripeRefundId: null,
      refundRequestedAt: null,
      checkedInAt: null,
    },
    {
      id: 'pending',
      status: 'PENDING_PAYMENT',
      amountCents: 1800,
      stripePaymentIntentId: null,
      stripeCheckoutSessionId: 'cs-1',
      refundRequestedAt: null,
    },
    {
      id: 'wait',
      status: 'WAITLISTED',
      amountCents: 1800,
      groupLabel: 'Easy',
      refundRequestedAt: null,
    },
  ]
  mocks.host.mockResolvedValue({ id: 'host-1' })
  mocks.lock.mockResolvedValue([{ id: 'event-1' }])
  mocks.event.mockImplementation(async () => ({ ...event }))
  mocks.updateEvent.mockImplementation(async ({ data }) => Object.assign(event, data))
  mocks.rsvp.mockImplementation(async ({ where }) =>
    reservations.find((r) => (where.id ? r.id === where.id : r.ticketCode === where.ticketCode)),
  )
  mocks.updateRsvp.mockImplementation(async ({ where, data }) =>
    Object.assign(
      reservations.find((r) => r.id === where.id),
      data,
    ),
  )
  mocks.updateRsvps.mockImplementation(async ({ where, data }) => {
    let count = 0
    for (const rsvp of reservations) {
      if (where.status && !where.status.in.includes(rsvp.status)) continue
      if (where.amountCents && rsvp.amountCents <= 0) continue
      if (where.stripePaymentIntentId?.not === null && !rsvp.stripePaymentIntentId) continue
      if (where.refundRequestedAt === null && rsvp.refundRequestedAt) continue
      Object.assign(rsvp, data)
      count++
    }
    return { count }
  })
  mocks.transaction.mockImplementation(async (fn) => {
    inTransaction = true
    try {
      return await fn({
        $queryRaw: mocks.lock,
        hostedEvent: { findUnique: mocks.event, update: mocks.updateEvent },
        eventRsvp: {
          findFirst: mocks.rsvp,
          update: mocks.updateRsvp,
          updateMany: mocks.updateRsvps,
        },
      })
    } finally {
      inTransaction = false
    }
  })
  mocks.processCancellation.mockImplementation(async () => {
    expect(inTransaction).toBe(false)
    return { notified: 3, notificationsPending: 0, refundsPending: 0, checkoutsPending: 0 }
  })
  mocks.refund.mockResolvedValue({ attempted: true, refunded: true, refundId: 're-1' })
  mocks.count.mockResolvedValue(1)
})
afterEach(() => {
  vi.useRealTimers()
})
const request = () =>
  new NextRequest('https://audit.invalid/api/host/events/event-1', { method: 'POST' })
const editRequest = () =>
  new NextRequest('https://audit.invalid/api/host/events/event-1', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      title: 'Session',
      date: '2027-01-15',
      startTime: '20:00',
      locationName: 'Park',
      status: 'CANCELLED',
    }),
  })

describe('event cancellation', () => {
  it('commits ticket cancellations and paid refund authorizations before external follow-up', async () => {
    const response = await PATCH(editRequest(), { params: Promise.resolve({ id: event.id }) })
    expect(response.status).toBe(200)
    expect(mocks.lock).toHaveBeenCalledOnce()
    expect(
      reservations.every(
        (r) => r.status === 'CANCELLED' && r.cancellationReason === 'EVENT_CANCELLED',
      ),
    ).toBe(true)
    expect(reservations[0].refundRequestedAt).toEqual(now)
    expect(reservations[1].refundRequestedAt).toBeNull()
    expect(reservations[2].refundRequestedAt).toBeNull()
    expect(mocks.processCancellation).toHaveBeenCalledWith(event.id, 'https://audit.invalid')
    expect(await response.json()).toMatchObject({ cancellationPending: false })
  })

  it('reports pending processing truthfully and retries follow-up for an already-cancelled event', async () => {
    event.status = 'CANCELLED'
    mocks.processCancellation.mockResolvedValue({
      notified: 1,
      notificationsPending: 1,
      refundsPending: 1,
      checkoutsPending: 0,
    })
    const response = await PATCH(editRequest(), { params: Promise.resolve({ id: event.id }) })
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ cancellationPending: true })
    expect(mocks.processCancellation).toHaveBeenCalledOnce()
  })

  it('lets a paid attendee refund a cancelled event even after cutoff and check-in', async () => {
    event.status = 'CANCELLED'
    reservations[0].checkedInAt = now
    const response = await cancel(request(), {
      params: Promise.resolve({ slug: event.slug, ticketCode: 'SB-PAID' }),
    })
    expect(response.status).toBe(200)
    expect(reservations[0].status).toBe('CANCELLED')
    expect(mocks.refund).toHaveBeenCalledWith(
      expect.objectContaining({ stripePaymentIntentId: 'pi-1', retryFailed: true }),
    )
  })

  it('keeps the paid cancellation cutoff on a live event', async () => {
    const response = await cancel(request(), {
      params: Promise.resolve({ slug: event.slug, ticketCode: 'SB-PAID' }),
    })
    expect(response.status).toBe(400)
    expect(mocks.refund).not.toHaveBeenCalled()
  })

  it('preserves a prior individual cancellation without refund if the session is later cancelled', async () => {
    event.status = 'CANCELLED'
    reservations[0].status = 'CANCELLED'
    reservations[0].refundRequestedAt = null
    const response = await cancel(request(), {
      params: Promise.resolve({ slug: event.slug, ticketCode: 'SB-PAID' }),
    })
    expect(response.status).toBe(200)
    expect(mocks.refund).not.toHaveBeenCalled()
    expect(reservations[0].refundRequestedAt).toBeNull()
    expect(mocks.updateRsvp).not.toHaveBeenCalled()
  })
})

describe('manual waitlist promotion', () => {
  it('refuses to overbook a full session', async () => {
    const response = await promote(request(), {
      params: Promise.resolve({ id: event.id, rsvpId: 'wait' }),
    })
    expect(response.status).toBe(409)
    expect(reservations[2].status).toBe('WAITLISTED')
    expect(mocks.notify).not.toHaveBeenCalled()
  })

  it('enforces group capacity even when overall capacity is unlimited', async () => {
    event.capacity = null
    event.groupBuckets = [{ label: 'Easy', capacity: 1 }]
    const response = await promote(request(), {
      params: Promise.resolve({ id: event.id, rsvpId: 'wait' }),
    })
    expect(response.status).toBe(409)
    expect(mocks.count).toHaveBeenCalledWith(expect.anything(), event.id, now, 'Easy')
    expect(reservations[2].status).toBe('WAITLISTED')
  })

  it('offers a paid place when capacity is available', async () => {
    mocks.count.mockResolvedValue(0)
    const response = await promote(request(), {
      params: Promise.resolve({ id: event.id, rsvpId: 'wait' }),
    })
    expect(response.status).toBe(200)
    expect(reservations[2].status).toBe('OFFERED')
    expect(mocks.notify).toHaveBeenCalledOnce()
  })

  it.each(['CANCELLED', 'ARCHIVED'])('does not promote into a %s event', async (status) => {
    event.status = status
    const response = await promote(request(), {
      params: Promise.resolve({ id: event.id, rsvpId: 'wait' }),
    })
    expect(response.status).toBe(409)
    expect(mocks.updateRsvp).not.toHaveBeenCalled()
  })
})
