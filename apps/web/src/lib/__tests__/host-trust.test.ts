// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ host: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ prisma: { host: { findUnique: mocks.host } } }))
import { getHostTrustSummary } from '@/lib/host-trust'
const host = {
  id: 'host-1',
  isVerified: false,
  stripeChargesEnabled: false,
  instagram: null,
  stravaUrl: null,
  events: [],
  feedbacks: [],
  safetyReports: [],
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-15T08:00:00Z'))
})
afterEach(() => vi.useRealTimers())

describe('host trust evidence', () => {
  it('never verifies a host using self-entered attendance alone', async () => {
    mocks.host.mockResolvedValue({
      ...host,
      events: [1, 2].map((id) => ({
        id,
        startsAt: new Date('2026-12-01T00:00:00Z'),
        endsAt: null,
        rsvps: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
      })),
    })
    const summary = await getHostTrustSummary('host-1')
    expect(summary).toMatchObject({
      isVerified: false,
      verificationReason: null,
      completedSessionsWithCheckins: 2,
      totalCheckedIn: 6,
    })
  })
  it('does not count future or ongoing sessions as completed attendance', async () => {
    mocks.host.mockResolvedValue({
      ...host,
      events: [
        {
          id: 'future',
          startsAt: new Date('2027-01-01T00:00:00Z'),
          endsAt: null,
          rsvps: [{ id: 'a' }],
        },
        {
          id: 'ongoing',
          startsAt: new Date('2026-12-15T07:00:00Z'),
          endsAt: null,
          rsvps: [{ id: 'b' }],
        },
        {
          id: 'ended',
          startsAt: new Date('2026-12-15T06:00:00Z'),
          endsAt: new Date('2026-12-15T07:00:00Z'),
          rsvps: [{ id: 'c' }],
        },
      ],
    })
    expect(await getHostTrustSummary('host-1')).toMatchObject({
      completedSessionsWithCheckins: 1,
      totalCheckedIn: 1,
      isVerified: false,
    })
  })
  it('preserves independent admin and Stripe verification', async () => {
    mocks.host.mockResolvedValue({ ...host, isVerified: true })
    expect(await getHostTrustSummary('host-1')).toMatchObject({
      isVerified: true,
      verificationReason: 'admin',
    })
    mocks.host.mockResolvedValue({ ...host, stripeChargesEnabled: true })
    expect(await getHostTrustSummary('host-1')).toMatchObject({
      isVerified: true,
      verificationReason: 'stripe_kyc',
    })
  })
})
