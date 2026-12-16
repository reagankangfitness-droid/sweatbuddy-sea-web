// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getPublicHostedEventBySlug } from '@/lib/hosted-events'

const db = vi.hoisted(() => ({
  findEvent: vi.fn(),
  findGrant: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    hostedEvent: { findUnique: db.findEvent },
    sessionStatusBeacon: { findFirst: async () => null },
    directoryReport: { findFirst: db.findGrant },
  },
}))
vi.mock('@/lib/host-trust', () => ({ getHostTrustSummary: async () => null }))

describe('public event links to clubs', () => {
  const event = {
    slug: 'coffee-run',
    communitySlug: 'striders',
    host: { email: 'Host@example.com' },
    startsAt: new Date('2026-12-17T01:00:00Z'),
    rsvps: [],
  }
  beforeEach(() => {
    vi.resetAllMocks()
    db.findEvent.mockResolvedValue(event)
  })
  it('shows the club only while its host holds an approved claim', async () => {
    db.findGrant.mockResolvedValueOnce({ id: 'approved' }).mockResolvedValueOnce(null)
    expect((await getPublicHostedEventBySlug(event.slug))?.communitySlug).toBe('striders')
    expect(db.findGrant).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          communitySlug: 'striders',
          issueType: 'claim_club',
          status: 'APPROVED',
          reporterEmail: { equals: 'host@example.com', mode: 'insensitive' },
        },
      }),
    )
    expect((await getPublicHostedEventBySlug(event.slug))?.communitySlug).toBeNull()
  })
  it('keeps the session available without a club link if approval cannot be checked', async () => {
    db.findGrant.mockRejectedValue(new Error('Unavailable'))
    const view = await getPublicHostedEventBySlug(event.slug)
    expect(view?.slug).toBe(event.slug)
    expect(view?.communitySlug).toBeNull()
  })
  it('skips the ownership lookup for an independent host', async () => {
    db.findEvent.mockResolvedValue({ ...event, communitySlug: null })
    expect((await getPublicHostedEventBySlug(event.slug))?.communitySlug).toBeNull()
    expect(db.findGrant).not.toHaveBeenCalled()
  })
})
