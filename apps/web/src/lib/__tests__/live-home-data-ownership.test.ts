// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  hostedEvents: vi.fn(),
  grants: vi.fn(),
  buildEvents: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    hostedEvent: { findMany: mocks.hostedEvents },
    directoryReport: { findMany: mocks.grants },
    sessionPulse: { findMany: async () => [] },
    sessionStatusBeacon: { findMany: async () => [] },
  },
}))
vi.mock('@/lib/directory', () => ({ getPublishedCommunities: async () => [] }))
vi.mock('@/lib/session-store', () => ({ getLiveScheduleRows: async () => [] }))
vi.mock('@/lib/weekly-sessions', () => ({ getUpcomingSessions: () => [] }))
vi.mock('@/lib/site-presence', () => ({ getAreaActivityPulse: async () => ({}) }))
vi.mock('@/lib/live-map', () => ({ buildLiveMapEvents: mocks.buildEvents }))

import { loadLiveDirectoryData } from '@/lib/live-home-data'

describe('public hosted-event directory attribution', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.hostedEvents.mockResolvedValue([
      {
        id: 'old-event',
        slug: 'social-run',
        communitySlug: 'real-club',
        host: { email: 'host@example.com', name: 'Independent Host', clubName: null },
        rsvps: [],
      },
    ])
    mocks.grants.mockResolvedValue([])
    mocks.buildEvents.mockReturnValue([])
  })

  it('removes preexisting unapproved club links from public map inputs', async () => {
    await loadLiveDirectoryData()
    expect(mocks.buildEvents).toHaveBeenCalledWith(
      expect.objectContaining({
        hostedEvents: [
          expect.objectContaining({ communitySlug: null, hostName: 'Independent Host' }),
        ],
      }),
    )
  })

  it('preserves approved attribution and removes it after revocation', async () => {
    mocks.grants.mockResolvedValue([
      { communitySlug: 'real-club', reporterEmail: 'host@example.com' },
    ])
    await loadLiveDirectoryData()
    expect(mocks.buildEvents).toHaveBeenLastCalledWith(
      expect.objectContaining({
        hostedEvents: [expect.objectContaining({ communitySlug: 'real-club' })],
      }),
    )
    mocks.grants.mockResolvedValue([])
    await loadLiveDirectoryData()
    expect(mocks.buildEvents).toHaveBeenLastCalledWith(
      expect.objectContaining({
        hostedEvents: [expect.objectContaining({ communitySlug: null })],
      }),
    )
  })
})
