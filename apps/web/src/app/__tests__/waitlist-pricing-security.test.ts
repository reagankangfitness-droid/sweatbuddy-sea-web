// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  bindCheckout: vi.fn(),
  checkout: vi.fn(),
  retrieveCheckout: vi.fn(),
  fee: vi.fn(),
  ticketEmail: vi.fn(),
  offerEmail: vi.fn(),
  afterTransaction: vi.fn(),
  tx: {
    $queryRaw: vi.fn(),
    hostedEvent: { findUnique: vi.fn() },
    eventRsvp: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
  },
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: mocks.transaction,
    eventRsvp: { updateMany: mocks.bindCheckout },
  },
}))
vi.mock('@/lib/stripe', () => ({
  stripe: {
    checkout: {
      sessions: {
        create: mocks.checkout,
        retrieve: mocks.retrieveCheckout,
        expire: vi.fn(),
      },
    },
  },
}))
vi.mock('@/lib/host-auth', () => ({ getCurrentHost: async () => ({ id: 'host-1' }) }))
vi.mock('@/lib/rate-limit', () => ({ checkApiRateLimit: async () => null }))
vi.mock('@/lib/event-ticket-email', () => ({
  sendHostedEventTicketEmail: mocks.ticketEmail,
  sendWaitlistOfferEmail: mocks.offerEmail,
}))
vi.mock('@/lib/host-ops', () => ({ computePlatformFeeCents: mocks.fee }))
vi.mock('@/lib/hosted-events', () => ({
  PENDING_HOLD_MINUTES: 15,
  PENDING_HOLD_MS: 15 * 60_000,
  CHECKOUT_HOLD_MS: 30 * 60_000,
  parseEventGroupBuckets: () => [],
  formatSgEventDateTime: () => ({ dateLabel: 'Saturday', timeLabel: '08:00' }),
  getAppBaseUrl: () => 'https://example.com',
}))

import { promoteWaitlistInTx } from '@/lib/hosted-event-waitlist'
import { POST as claim } from '@/app/api/events/[slug]/rsvp/[ticketCode]/claim/route'
import { POST as hostPromote } from '@/app/api/host/events/[id]/rsvps/[rsvpId]/promote/route'

function eventFixture(priceCents = 2500) {
  return {
    id: 'event-1',
    hostId: 'host-1',
    slug: 'social-run',
    title: 'Social run',
    startsAt: new Date('2027-01-02T00:00:00Z'),
    endsAt: null,
    locationName: 'Marina Bay',
    locationUrl: null,
    capacity: 10,
    priceCents,
    currency: 'sgd',
    status: 'PUBLISHED',
    groupBuckets: null,
    host: {
      name: 'Host',
      clubName: null,
      stripeAccountId: 'acct_test',
      stripeChargesEnabled: true,
    },
  }
}
function rsvpFixture() {
  return {
    id: 'rsvp-1',
    hostedEventId: 'event-1',
    ticketCode: 'SB-PRIVATE',
    name: 'Attendee',
    email: 'attendee@example.com',
    status: 'OFFERED',
    amountCents: 1000,
    currency: 'sgd',
    paidAt: null as Date | null,
    expiresAt: new Date(Date.now() + 10 * 60_000),
    stripeCheckoutSessionId: null as string | null,
  }
}

let currentEvent: ReturnType<typeof eventFixture>
let currentRsvp: ReturnType<typeof rsvpFixture>
const req = () =>
  new NextRequest('https://example.com/api/events/social-run/rsvp/SB-PRIVATE/claim', {
    method: 'POST',
  })
const claimContext = { params: Promise.resolve({ slug: 'social-run', ticketCode: 'SB-PRIVATE' }) }
const promoteContext = { params: Promise.resolve({ id: 'event-1', rsvpId: 'rsvp-1' }) }

describe('waitlist price snapshots', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    currentEvent = eventFixture()
    currentRsvp = rsvpFixture()
    mocks.tx.$queryRaw.mockResolvedValue([{ id: 'event-1' }])
    mocks.tx.hostedEvent.findUnique.mockImplementation(async () => currentEvent)
    mocks.tx.eventRsvp.findFirst.mockImplementation(async () => ({ ...currentRsvp }))
    mocks.tx.eventRsvp.findMany.mockImplementation(async () => [{ ...currentRsvp }])
    mocks.tx.eventRsvp.count.mockResolvedValue(0)
    mocks.tx.eventRsvp.updateMany.mockResolvedValue({ count: 0 })
    mocks.tx.eventRsvp.update.mockImplementation(async ({ data }) => {
      currentRsvp = { ...currentRsvp, ...data }
      return { ...currentRsvp }
    })
    mocks.transaction.mockImplementation(async (callback) => {
      const result = await callback(mocks.tx)
      mocks.afterTransaction()
      return result
    })
    mocks.bindCheckout.mockResolvedValue({ count: 1 })
    mocks.checkout.mockResolvedValue({
      id: 'cs_test',
      url: 'https://checkout.stripe.com/test',
      expires_at: Math.floor(Date.now() / 1000) + 1800,
    })
    mocks.fee.mockImplementation((amount: number) => Math.round(amount * 0.05))
  })

  it('snapshots the current paid price when automatically promoting a waitlisted attendee', async () => {
    currentRsvp.status = 'WAITLISTED'
    await promoteWaitlistInTx(
      mocks.tx as unknown as Prisma.TransactionClient,
      currentEvent,
      new Date(),
    )
    expect(currentRsvp).toMatchObject({
      status: 'OFFERED',
      amountCents: 2500,
      currency: 'sgd',
      paidAt: null,
    })
  })

  it('sets a zero amount when a formerly paid event becomes free before promotion', async () => {
    currentEvent.priceCents = 0
    currentRsvp.status = 'WAITLISTED'
    await promoteWaitlistInTx(
      mocks.tx as unknown as Prisma.TransactionClient,
      currentEvent,
      new Date(),
    )
    expect(currentRsvp).toMatchObject({
      status: 'CONFIRMED',
      amountCents: 0,
      currency: 'sgd',
      expiresAt: null,
    })
  })

  it('creates a paid offer with the current price when a formerly free event becomes paid', async () => {
    currentRsvp.status = 'WAITLISTED'
    currentRsvp.amountCents = 0
    await promoteWaitlistInTx(
      mocks.tx as unknown as Prisma.TransactionClient,
      currentEvent,
      new Date(),
    )
    expect(currentRsvp).toMatchObject({ status: 'OFFERED', amountCents: 2500, paidAt: null })
  })

  it('saves the current claim price before creating checkout and charges that exact snapshot', async () => {
    expect((await claim(req(), claimContext)).status).toBe(200)
    expect(currentRsvp).toMatchObject({
      status: 'PENDING_PAYMENT',
      amountCents: 2500,
      currency: 'sgd',
    })
    expect(mocks.checkout).toHaveBeenCalledWith(
      expect.objectContaining({
        line_items: [
          expect.objectContaining({
            price_data: expect.objectContaining({ unit_amount: 2500, currency: 'sgd' }),
          }),
        ],
      }),
      expect.anything(),
    )
    expect(mocks.fee).toHaveBeenCalledWith(2500)
  })

  it('uses the saved reservation price even if the event price changes after the transaction', async () => {
    mocks.afterTransaction.mockImplementation(() => {
      currentEvent.priceCents = 9000
    })
    expect((await claim(req(), claimContext)).status).toBe(200)
    expect(currentRsvp.amountCents).toBe(2500)
    expect(mocks.checkout).toHaveBeenCalledWith(
      expect.objectContaining({
        line_items: [
          expect.objectContaining({ price_data: expect.objectContaining({ unit_amount: 2500 }) }),
        ],
      }),
      expect.anything(),
    )
    expect(mocks.fee).toHaveBeenCalledWith(2500)
  })

  it('confirms a paid offer for free when the current event price is zero', async () => {
    currentEvent.priceCents = 0
    expect((await claim(req(), claimContext)).status).toBe(200)
    expect(currentRsvp).toMatchObject({ status: 'CONFIRMED', amountCents: 0, currency: 'sgd' })
    expect(mocks.checkout).not.toHaveBeenCalled()
    expect(mocks.ticketEmail).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 0 }))
  })

  it('does not change an already active checkout quote when resuming payment', async () => {
    currentRsvp.status = 'PENDING_PAYMENT'
    currentRsvp.stripeCheckoutSessionId = 'cs_existing'
    mocks.retrieveCheckout.mockResolvedValue({
      status: 'open',
      expires_at: Math.floor(Date.now() / 1000) + 600,
      url: 'https://checkout.stripe.com/existing',
    })
    expect((await claim(req(), claimContext)).status).toBe(200)
    expect(currentRsvp.amountCents).toBe(1000)
    expect(mocks.tx.eventRsvp.update).not.toHaveBeenCalled()
    expect(mocks.checkout).not.toHaveBeenCalled()
  })

  it('snapshots the current amount when the host manually promotes a formerly free attendee', async () => {
    currentRsvp.status = 'WAITLISTED'
    currentRsvp.amountCents = 0
    expect((await hostPromote(req(), promoteContext)).status).toBe(200)
    expect(currentRsvp).toMatchObject({ status: 'OFFERED', amountCents: 2500, currency: 'sgd' })
  })

  it('clears the old paid amount when the host manually promotes to a free event', async () => {
    currentEvent.priceCents = 0
    currentRsvp.status = 'WAITLISTED'
    expect((await hostPromote(req(), promoteContext)).status).toBe(200)
    expect(currentRsvp).toMatchObject({ status: 'CONFIRMED', amountCents: 0, currency: 'sgd' })
  })
})
