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

describe('public host evidence', () => {
  const session = {
    id: 'listed',
    startsAt: new Date('2026-12-15T07:00:00Z'),
    endsAt: null,
    rsvps: [{ id: 'a' }, { id: 'b' }],
  }
  const feedback = {
    hostedEventId: session.id,
    wouldJoinAgain: true,
    vibeTags: ['great-pacing'],
  }

  it('restricts sessions and feedback to public listings while checking every open report', async () => {
    mocks.host.mockResolvedValue({
      ...host,
      stripeChargesEnabled: true,
      safetyReports: [{ id: 'open' }],
    })
    const summary = await getHostTrustSummary(host.id, { publicOnly: true })
    const { select } = mocks.host.mock.lastCall![0]
    const publicEvents = { status: 'PUBLISHED', listedOnMap: true }
    expect(select.events.where).toEqual(publicEvents)
    expect(select.feedbacks.where).toEqual({ hostedEvent: publicEvents })
    expect(select.safetyReports.where).toEqual({ status: 'OPEN' })
    expect(summary).toMatchObject({
      isVerified: false,
      sessionsHosted: 0,
      feedbackCount: 0,
      wouldJoinAgainPct: null,
      topVibeTags: [],
    })
  })

  it('uses the public end time for attendance, repeat interest and guest feedback tags', async () => {
    mocks.host.mockResolvedValue({
      ...host,
      events: [
        session,
        { ...session, id: 'empty', rsvps: [] },
        { ...session, id: 'ongoing', endsAt: new Date('2026-12-15T08:30:00Z') },
        { ...session, id: 'future', startsAt: new Date('2026-12-16T08:00:00Z') },
      ],
      feedbacks: [
        feedback,
        { ...feedback, wouldJoinAgain: false },
        { ...feedback, hostedEventId: 'ongoing', vibeTags: ['solo-friendly'] },
        { ...feedback, hostedEventId: 'unlisted', vibeTags: ['started-on-time'] },
      ],
    })
    expect(await getHostTrustSummary(host.id, { publicOnly: true })).toMatchObject({
      sessionsHosted: 2,
      completedSessionsWithCheckins: 1,
      totalCheckedIn: 2,
      feedbackCount: 2,
      wouldJoinAgainPct: 50,
      topVibeTags: [{ slug: 'great-pacing', count: 2 }],
      isVerified: false,
    })
  })

  it('retains account-wide history and feedback when publicOnly is omitted', async () => {
    mocks.host.mockResolvedValue({ ...host, events: [session], feedbacks: [feedback] })
    expect(await getHostTrustSummary(host.id)).toMatchObject({
      sessionsHosted: 1,
      totalCheckedIn: 0,
      feedbackCount: 1,
      wouldJoinAgainPct: 100,
    })
    const { select } = mocks.host.mock.lastCall![0]
    expect(select.events.where).toEqual({ status: 'PUBLISHED' })
    expect(select.feedbacks.where).toBeUndefined()
  })
})
