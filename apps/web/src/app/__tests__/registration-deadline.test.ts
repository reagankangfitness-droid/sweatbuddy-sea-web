// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { hasHostedEventEnded } from '@/lib/hosted-event-time'

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  lock: vi.fn(),
  event: vi.fn(),
  create: vi.fn(),
  find: vi.fn(),
  update: vi.fn(),
  checkout: vi.fn(),
  limit: vi.fn(),
  promote: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({ prisma: { $transaction: mocks.transaction } }))
vi.mock('@/lib/stripe', () => ({ stripe: { checkout: { sessions: { create: mocks.checkout } } } }))
vi.mock('@/lib/rate-limit', () => ({ checkApiRateLimit: mocks.limit }))
vi.mock('@/lib/host-ops', () => ({
  computePlatformFeeCents: () => 0,
  extractClientIp: () => '127.0.0.1',
}))
vi.mock('@/lib/hosted-event-waitlist', () => ({
  expireStaleHoldsTx: vi.fn(),
  countActiveSpotsTx: () => 0,
  promoteWaitlistInTx: mocks.promote,
  notifyPromotedAttendees: vi.fn(),
  reconcileAndBackfillEvent: vi.fn(),
}))
vi.mock('@/lib/event-ticket-email', () => ({
  sendHostedEventTicketEmail: vi.fn(),
  sendWaitlistJoinedEmail: vi.fn(),
  sendReservationRecoveryEmail: vi.fn(),
}))
import { POST as rsvp } from '@/app/api/events/[slug]/rsvp/route'
import { POST as claim } from '@/app/api/events/[slug]/rsvp/[ticketCode]/claim/route'

const now = new Date('2026-12-15T12:00:00Z')
function event(overrides = {}) {
  return {
    id: 'event-1',
    slug: 'social-run',
    title: 'Social run',
    status: 'PUBLISHED',
    hostId: 'host-1',
    startsAt: new Date('2026-12-15T10:00:00Z'),
    endsAt: new Date('2026-12-15T11:00:00Z'),
    capacity: 10,
    groupBuckets: [],
    priceCents: 0,
    currency: 'sgd',
    waiverText: 'Waiver',
    locationName: 'Marina Barrage',
    host: { name: 'Host' },
    ...overrides,
  }
}
function request() {
  return new NextRequest('https://www.sweatbuddies.co/api/events/social-run/rsvp', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'Attendee',
      email: 'attendee@example.invalid',
      phone: '12345678',
      waiverAccepted: true,
    }),
  })
}
const context = () => ({ params: Promise.resolve({ slug: 'social-run', ticketCode: 'SB-ABC234' }) })
beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers()
  vi.setSystemTime(now)
  mocks.transaction.mockImplementation(async (fn) =>
    fn({
      $queryRaw: mocks.lock,
      hostedEvent: { findUnique: mocks.event },
      hostBlockedAttendee: { findUnique: async () => null },
      eventRsvp: { findFirst: mocks.find, create: mocks.create, updateMany: mocks.update },
    }),
  )
  mocks.lock.mockResolvedValue([{ id: 'event-1' }])
  mocks.event.mockResolvedValue(event())
  mocks.limit.mockResolvedValue(null)
  mocks.find.mockResolvedValue(null)
  mocks.promote.mockResolvedValue([])
  mocks.create.mockImplementation(async ({ data }) => ({ id: 'rsvp-1', ...data }))
})
afterEach(() => vi.useRealTimers())

describe('registration deadlines', () => {
  it.each([0, 1800])(
    'rejects a new ended-event RSVP at price %i before reserving or charging',
    async (priceCents) => {
      mocks.event.mockResolvedValue(event({ priceCents }))
      const response = await rsvp(request(), context())
      expect(response.status).toBe(410)
      expect(await response.json()).toMatchObject({ error: expect.stringContaining('ended') })
      expect(mocks.create).not.toHaveBeenCalled()
      expect(mocks.checkout).not.toHaveBeenCalled()
      expect(mocks.promote).not.toHaveBeenCalled()
    },
  )
  it('rejects claiming or resuming an ended-event checkout', async () => {
    mocks.find.mockResolvedValue({
      status: 'PENDING_PAYMENT',
      expiresAt: new Date(now.getTime() + 60_000),
    })
    const response = await claim(request(), context())
    expect(response.status).toBe(410)
    expect(mocks.checkout).not.toHaveBeenCalled()
  })
  it('still recovers an existing confirmed ticket after the event has ended', async () => {
    mocks.find.mockResolvedValue({
      id: 'rsvp-1',
      ticketCode: 'SB-ABC234',
      email: 'attendee@example.invalid',
      status: 'CONFIRMED',
    })
    const response = await rsvp(request(), context())
    expect(response.status).toBe(202)
    expect(await response.json()).toMatchObject({ recoveryRequired: true })
    expect(mocks.create).not.toHaveBeenCalled()
  })
  it.each([
    { startsAt: new Date('2026-12-15T11:30:00Z'), endsAt: null },
    { endsAt: new Date('2026-12-15T13:00:00Z') },
  ])('keeps registration open while the session is in progress (%j)', async (timing) => {
    mocks.event.mockResolvedValue(event(timing))
    const response = await rsvp(request(), context())
    expect(response.status).toBe(201)
    expect(await response.json()).toMatchObject({ status: 'CONFIRMED' })
    expect(mocks.create).toHaveBeenCalledOnce()
  })
  it('uses the explicit end and closes exactly at the one-hour fallback boundary', () => {
    expect(hasHostedEventEnded(event({ endsAt: now }), now)).toBe(true)
    expect(
      hasHostedEventEnded(event({ startsAt: new Date('2026-12-15T11:00:00Z'), endsAt: null }), now),
    ).toBe(true)
    expect(hasHostedEventEnded(event({ endsAt: new Date('2026-12-15T12:00:00.001Z') }), now)).toBe(
      false,
    )
  })
})
