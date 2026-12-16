// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const mocks = vi.hoisted(() => ({
  limit: vi.fn(),
  transaction: vi.fn(),
  lock: vi.fn(),
  event: vi.fn(),
  blocked: vi.fn(),
  rsvps: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    count: vi.fn(),
  },
  checkout: { create: vi.fn(), retrieve: vi.fn(), expire: vi.fn() },
  signature: vi.fn(),
  intent: vi.fn(),
  directRefund: vi.fn(),
  directRefundRead: vi.fn(),
  refund: vi.fn(),
  syncRefund: vi.fn(),
  unassignedRefund: vi.fn(),
  syncUnassigned: vi.fn(),
  expire: vi.fn(),
  promote: vi.fn(),
  count: vi.fn(),
  reconcile: vi.fn(),
  notify: vi.fn(),
  recovery: vi.fn(),
  ticketMail: vi.fn(),
  waitlistMail: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: mocks.transaction,
    $queryRaw: mocks.lock,
    hostedEvent: { findUnique: mocks.event },
    hostBlockedAttendee: { findUnique: mocks.blocked },
    eventRsvp: mocks.rsvps,
  },
}))
vi.mock('@/lib/stripe', () => ({
  stripe: {
    checkout: { sessions: mocks.checkout },
    webhooks: { constructEvent: mocks.signature },
    paymentIntents: { retrieve: mocks.intent },
    refunds: { create: mocks.directRefund, retrieve: mocks.directRefundRead },
  },
}))
vi.mock('@/lib/rate-limit', () => ({ checkApiRateLimit: mocks.limit }))
vi.mock('@/lib/hosted-event-waitlist', () => ({
  expireStaleHoldsTx: mocks.expire,
  promoteWaitlistInTx: mocks.promote,
  countActiveSpotsTx: mocks.count,
  reconcileAndBackfillEvent: mocks.reconcile,
  notifyPromotedAttendees: mocks.notify,
}))
vi.mock('@/lib/event-ticket-email', () => ({
  sendReservationRecoveryEmail: mocks.recovery,
  sendHostedEventTicketEmail: mocks.ticketMail,
  sendWaitlistJoinedEmail: mocks.waitlistMail,
}))
vi.mock('@/lib/stripe-refunds', () => ({
  issueRsvpStripeRefund: mocks.refund,
  syncRsvpStripeRefund: mocks.syncRefund,
}))
vi.mock('@/lib/unassigned-checkout-refunds', () => ({
  requestUnassignedCheckoutRefund: mocks.unassignedRefund,
  syncUnassignedCheckoutRefund: mocks.syncUnassigned,
}))

import { POST as rsvp } from '@/app/api/events/[slug]/rsvp/route'
import { POST as claim } from '@/app/api/events/[slug]/rsvp/[ticketCode]/claim/route'
import { POST as cancel } from '@/app/api/events/[slug]/rsvp/[ticketCode]/cancel/route'
import { POST as webhook } from '@/app/api/webhooks/stripe/route'

const now = new Date('2026-12-15T12:00:00Z')
const eventBase = {
  id: 'event-1',
  slug: 'social-run',
  title: 'Social Run',
  status: 'PUBLISHED',
  hostId: 'host-1',
  startsAt: new Date('2027-01-15T12:00:00Z'),
  endsAt: null,
  capacity: 2,
  groupBuckets: [] as Array<{ label: string; capacity: number | null }>,
  priceCents: 1800,
  currency: 'sgd',
  requireEmergencyContact: false,
  waiverText: 'Waiver',
  cancelCutoffHours: 24,
  locationName: 'East Coast Park',
  locationUrl: null,
  host: { name: 'Host', clubName: 'Club', stripeAccountId: null, stripeChargesEnabled: false },
}
const reservationBase = {
  id: 'rsvp-1',
  hostedEventId: 'event-1',
  ticketCode: 'SB-ABC234',
  email: 'attendee@example.invalid',
  name: 'Stored attendee',
  phone: '12345678',
  status: 'PENDING_PAYMENT',
  groupLabel: null as string | null,
  amountCents: 1800,
  currency: 'sgd',
  expiresAt: new Date(now.getTime() + 30 * 60_000),
  stripeCheckoutSessionId: 'cs_expected',
  stripePaymentIntentId: null as string | null,
  stripeRefundId: null as string | null,
  refundRequestedAt: null as Date | null,
  paidAt: null as Date | null,
  cancelledAt: null as Date | null,
  checkedInAt: null,
  hostedEvent: eventBase,
}
let event = { ...eventBase }
let reservation = { ...reservationBase }
const paidSession = {
  id: 'cs_expected',
  mode: 'payment',
  payment_status: 'paid',
  payment_intent: 'pi_expected',
  amount_total: 1800,
  currency: 'sgd',
  metadata: { type: 'hosted_event_rsvp', rsvpId: 'rsvp-1', hostedEventId: 'event-1' },
}

function request(body?: unknown) {
  return new NextRequest('https://www.sweatbuddies.co/api/events/social-run/rsvp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'stripe-signature': 'test-signature' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}
const context = () => ({
  params: Promise.resolve({ slug: event.slug, ticketCode: reservation.ticketCode }),
})
function registration() {
  return request({
    name: 'Submitted name',
    email: reservation.email,
    phone: '87654321',
    waiverAccepted: true,
  })
}
function stripeEvent(session = paidSession, type = 'checkout.session.completed') {
  mocks.signature.mockReturnValue({ type, data: { object: session } })
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers()
  vi.setSystemTime(now)
  vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'local-test-secret')
  event = { ...eventBase, groupBuckets: [] }
  reservation = { ...reservationBase, hostedEvent: event }
  const tx = {
    $queryRaw: mocks.lock,
    hostedEvent: { findUnique: mocks.event },
    hostBlockedAttendee: { findUnique: mocks.blocked },
    eventRsvp: mocks.rsvps,
  }
  mocks.transaction.mockImplementation(async (fn) => fn(tx))
  mocks.lock.mockResolvedValue([{ id: event.id }])
  mocks.event.mockImplementation(async () => event)
  mocks.blocked.mockResolvedValue(null)
  mocks.limit.mockResolvedValue(null)
  mocks.rsvps.findFirst.mockResolvedValue(null)
  mocks.rsvps.findUnique.mockImplementation(async ({ where }) =>
    where.stripeCheckoutSessionId &&
    where.stripeCheckoutSessionId !== reservation.stripeCheckoutSessionId
      ? null
      : { ...reservation, hostedEvent: event },
  )
  mocks.rsvps.create.mockImplementation(async ({ data }) => ({ ...reservation, ...data }))
  mocks.rsvps.update.mockImplementation(async ({ data }) => {
    reservation = { ...reservation, ...data }
    return { ...reservation }
  })
  mocks.rsvps.updateMany.mockResolvedValue({ count: 1 })
  mocks.promote.mockResolvedValue([])
  mocks.count.mockResolvedValue(1)
  mocks.reconcile.mockResolvedValue([])
  mocks.recovery.mockResolvedValue(undefined)
  mocks.refund.mockResolvedValue({ attempted: true, refunded: true, refundId: 're_test' })
  mocks.unassignedRefund.mockResolvedValue({
    attempted: true,
    refunded: true,
    refundId: 're_unassigned',
  })
  mocks.checkout.create.mockResolvedValue({
    id: 'cs_expected',
    url: 'https://checkout.stripe.com/test',
    expires_at: now.getTime() / 1000 + 1800,
  })
  mocks.checkout.retrieve.mockResolvedValue({
    status: 'open',
    url: 'https://checkout.stripe.com/resume',
    expires_at: now.getTime() / 1000 + 1800,
  })
  mocks.intent.mockResolvedValue({ transfer_data: null })
  mocks.directRefund.mockResolvedValue({ id: 're_unassigned', status: 'succeeded' })
  mocks.directRefundRead.mockResolvedValue({ id: 're_unassigned', status: 'succeeded' })
  stripeEvent()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('reservation ownership', () => {
  it.each(['CONFIRMED', 'WAITLISTED', 'OFFERED', 'PENDING_PAYMENT'])(
    'delivers an existing %s reservation privately, without disclosing or changing it',
    async (status) => {
      reservation.status = status
      mocks.rsvps.findFirst.mockResolvedValue(reservation)
      const response = await rsvp(registration(), { params: Promise.resolve({ slug: event.slug }) })
      expect(response.status).toBe(202)
      const body = await response.json()
      expect(body).toMatchObject({ recoveryRequired: true })
      for (const key of ['ticketCode', 'ticketUrl', 'checkoutUrl', 'position'])
        expect(body).not.toHaveProperty(key)
      expect(mocks.recovery).toHaveBeenCalledWith(
        expect.objectContaining({
          to: reservation.email,
          ticketUrl: expect.stringContaining(reservation.ticketCode),
        }),
      )
      expect(mocks.rsvps.create).not.toHaveBeenCalled()
      expect(mocks.rsvps.update).not.toHaveBeenCalled()
      expect(mocks.rsvps.updateMany).not.toHaveBeenCalled()
      expect(mocks.expire).not.toHaveBeenCalled()
      expect(mocks.checkout.create).not.toHaveBeenCalled()
    },
  )

  it('still creates and returns a new free reservation', async () => {
    event.priceCents = 0
    const response = await rsvp(registration(), { params: Promise.resolve({ slug: event.slug }) })
    expect(response.status).toBe(201)
    expect(await response.json()).toMatchObject({
      status: 'CONFIRMED',
      ticketCode: expect.stringMatching(/^SB-/),
    })
    expect(mocks.ticketMail).toHaveBeenCalledOnce()
  })

  it('aligns new paid holds with the actual 30-minute checkout expiry', async () => {
    const response = await rsvp(registration(), { params: Promise.resolve({ slug: event.slug }) })
    expect(response.status).toBe(201)
    expect(mocks.rsvps.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        expiresAt: new Date(now.getTime() + 30 * 60_000),
      }),
    })
    expect(mocks.rsvps.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 'PENDING_PAYMENT' }),
        data: expect.objectContaining({ expiresAt: new Date(now.getTime() + 30 * 60_000) }),
      }),
    )
  })

  it('stops rate-limited requests before database access', async () => {
    mocks.limit.mockResolvedValue(NextResponse.json({ error: 'limited' }, { status: 429 }))
    expect(
      (await rsvp(registration(), { params: Promise.resolve({ slug: event.slug }) })).status,
    ).toBe(429)
    expect(mocks.transaction).not.toHaveBeenCalled()
  })

  it('resumes a checkout only through its private ticket without creating another session', async () => {
    mocks.rsvps.findFirst.mockResolvedValue(reservation)
    const response = await claim(request(), context())
    expect(await response.json()).toMatchObject({
      checkoutUrl: 'https://checkout.stripe.com/resume',
    })
    expect(mocks.checkout.retrieve).toHaveBeenCalledWith('cs_expected')
    expect(mocks.checkout.create).not.toHaveBeenCalled()
    expect(mocks.rsvps.update).not.toHaveBeenCalled()
  })
})

describe('payment state and webhook integrity', () => {
  it('rejects invalid Stripe signatures before reading booking data', async () => {
    mocks.signature.mockImplementation(() => {
      throw new Error('bad signature')
    })
    expect((await webhook(request({}))).status).toBe(400)
    expect(mocks.rsvps.findUnique).not.toHaveBeenCalled()
  })

  it.each(['EXPIRED', 'CANCELLED', 'WAITLISTED'])(
    'refunds a paid %s reservation rather than reactivating it',
    async (status) => {
      reservation.status = status
      expect((await webhook(request({}))).status).toBe(200)
      expect(mocks.refund).toHaveBeenCalledWith(
        expect.objectContaining({ stripePaymentIntentId: 'pi_expected' }),
      )
      expect(mocks.rsvps.update.mock.calls.some(([arg]) => arg.data.status === 'CONFIRMED')).toBe(
        false,
      )
      expect(mocks.ticketMail).not.toHaveBeenCalled()
    },
  )

  it('refunds a payment whose hold expired before confirmation', async () => {
    reservation.expiresAt = new Date(now.getTime() - 1)
    expect((await webhook(request({}))).status).toBe(200)
    expect(mocks.refund).toHaveBeenCalledOnce()
    expect(reservation.status).toBe('EXPIRED')
  })

  it('refunds a delayed payment after the session has ended', async () => {
    event.startsAt = new Date(now.getTime() - 2 * 60 * 60_000)
    expect((await webhook(request({}))).status).toBe(200)
    expect(mocks.refund).toHaveBeenCalledOnce()
    expect(reservation.status).toBe('EXPIRED')
  })

  it('confirms a valid paid hold once under the event lock', async () => {
    expect((await webhook(request({}))).status).toBe(200)
    expect(reservation.status).toBe('CONFIRMED')
    expect(mocks.lock).toHaveBeenCalledOnce()
    expect(mocks.ticketMail).toHaveBeenCalledOnce()
    expect((await webhook(request({}))).status).toBe(200)
    expect(mocks.ticketMail).toHaveBeenCalledOnce()
    expect(mocks.refund).not.toHaveBeenCalled()
  })

  it('does not oversell when capacity is reduced below existing holds', async () => {
    event.capacity = 1
    mocks.count.mockResolvedValue(2)
    expect((await webhook(request({}))).status).toBe(200)
    expect(mocks.refund).toHaveBeenCalledOnce()
    expect(reservation.status).not.toBe('CONFIRMED')
  })

  it('enforces the selected pace group capacity too', async () => {
    event.groupBuckets = [{ label: 'Easy', capacity: 1 }]
    reservation.groupLabel = 'Easy'
    mocks.count.mockResolvedValueOnce(2).mockResolvedValueOnce(2)
    expect((await webhook(request({}))).status).toBe(200)
    expect(mocks.refund).toHaveBeenCalledOnce()
  })

  it.each([
    { amount_total: 1 },
    { currency: 'usd' },
    { metadata: { ...paidSession.metadata, hostedEventId: 'different-event' } },
    { metadata: { ...paidSession.metadata, rsvpId: 'different-rsvp' } },
  ])('refunds a checkout whose payment does not match its reservation: %o', async (change) => {
    stripeEvent({ ...paidSession, ...change })
    expect((await webhook(request({}))).status).toBe(200)
    expect(mocks.refund).toHaveBeenCalledOnce()
    expect(reservation.status).not.toBe('CONFIRMED')
  })

  it('never assigns a different checkout to the reservation named in metadata', async () => {
    stripeEvent({ ...paidSession, id: 'cs_superseded' })
    expect((await webhook(request({}))).status).toBe(200)
    expect(mocks.rsvps.update).not.toHaveBeenCalled()
    expect(mocks.unassignedRefund).toHaveBeenCalledWith({
      checkoutSessionId: 'cs_superseded',
      stripePaymentIntentId: 'pi_expected',
      amountCents: 1800,
    })
  })

  it('keeps retrying an unassigned checkout refund while Stripe reports it pending', async () => {
    stripeEvent({ ...paidSession, id: 'cs_superseded' })
    mocks.unassignedRefund.mockResolvedValue({
      refunded: false,
      refundId: 're_unassigned',
      status: 'pending',
    })
    expect((await webhook(request({}))).status).toBe(500)
    expect(mocks.rsvps.update).not.toHaveBeenCalled()
  })

  it('returns failure so Stripe retries an unfulfilled refund', async () => {
    reservation.status = 'EXPIRED'
    mocks.refund.mockResolvedValue({ attempted: true, refunded: false })
    expect((await webhook(request({}))).status).toBe(500)
    expect(reservation.status).not.toBe('CONFIRMED')
  })

  it('preserves a host cancellation without a refund when an old paid event is replayed', async () => {
    reservation.status = 'CANCELLED'
    reservation.paidAt = new Date(now.getTime() - 60_000)
    reservation.stripePaymentIntentId = 'pi_expected'
    expect((await webhook(request({}))).status).toBe(200)
    expect(mocks.refund).not.toHaveBeenCalled()
  })

  it('does not expire a newer checkout when an older session expires', async () => {
    mocks.rsvps.findFirst.mockResolvedValue(null)
    stripeEvent({ ...paidSession, id: 'cs_old' }, 'checkout.session.expired')
    expect((await webhook(request({}))).status).toBe(200)
    expect(mocks.rsvps.updateMany).not.toHaveBeenCalled()
    expect(mocks.rsvps.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { stripeCheckoutSessionId: 'cs_old', status: 'PENDING_PAYMENT' },
      }),
    )
  })
})

describe('refund webhook reconciliation', () => {
  it.each(['refund.created', 'refund.updated', 'refund.failed'])(
    'reconciles %s using current provider state',
    async (type) => {
      mocks.signature.mockReturnValue({ type, data: { object: { id: 're_current' } } })
      expect((await webhook(request({}))).status).toBe(200)
      expect(mocks.syncRefund).toHaveBeenCalledWith('re_current')
      expect(mocks.syncUnassigned).toHaveBeenCalledWith('re_current')
      expect(mocks.rsvps.update).not.toHaveBeenCalled()
    },
  )

  it('requests a retry if refund reconciliation cannot complete', async () => {
    mocks.signature.mockReturnValue({
      type: 'refund.updated',
      data: { object: { id: 're_current' } },
    })
    mocks.syncRefund.mockRejectedValue(new Error('Temporary provider failure'))
    expect((await webhook(request({}))).status).toBe(500)
  })
})

describe('retryable authorized refunds', () => {
  it('allows a cancelled ticket to retry a previously requested refund', async () => {
    reservation.status = 'CANCELLED'
    reservation.refundRequestedAt = now
    reservation.stripePaymentIntentId = 'pi_expected'
    mocks.rsvps.findFirst.mockResolvedValue(reservation)
    const response = await cancel(request(), context())
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ alreadyCancelled: true, refunded: true })
    expect(mocks.refund).toHaveBeenCalledOnce()
  })

  it('cannot turn a host cancellation without refund into a public refund request', async () => {
    reservation.status = 'CANCELLED'
    reservation.stripePaymentIntentId = 'pi_expected'
    mocks.rsvps.findFirst.mockResolvedValue(reservation)
    expect((await cancel(request(), context())).status).toBe(200)
    expect(mocks.refund).not.toHaveBeenCalled()
  })

  it('reports a transient refund failure, then succeeds on retry', async () => {
    reservation.status = 'CONFIRMED'
    reservation.stripePaymentIntentId = 'pi_expected'
    mocks.rsvps.findFirst.mockImplementation(async () => ({ ...reservation }))
    mocks.refund.mockResolvedValueOnce({ attempted: true, refunded: false, error: 'temporary' })
    const first = await cancel(request(), context())
    expect(first.status).toBe(503)
    expect(await first.json()).toMatchObject({ refundPending: true })
    expect(reservation.refundRequestedAt).toEqual(now)
    const second = await cancel(request(), context())
    expect(second.status).toBe(200)
    expect(await second.json()).toMatchObject({ refunded: true })
  })
})
