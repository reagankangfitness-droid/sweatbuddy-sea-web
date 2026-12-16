// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { filterCommunities } from '@/lib/directory'
import { formatPriceBadge } from '@/lib/directory-constants'
import { loadLiveDirectoryData } from '@/lib/live-home-data'
import { getEventTimeInfo, matchesTimeFilter } from '@/lib/live-map'

const mocks = vi.hoisted(() => ({ hostedEvents: vi.fn(), schedule: vi.fn(), communities: vi.fn() }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    hostedEvent: { findMany: mocks.hostedEvents },
    community: { findMany: mocks.communities },
    sessionPulse: { findMany: async () => [] },
    sessionStatusBeacon: { findMany: async () => [] },
  },
}))
vi.mock('@/lib/session-store', () => ({ getLiveScheduleRows: mocks.schedule }))
vi.mock('@/lib/site-presence', () => ({ getAreaActivityPulse: async () => ({}) }))
vi.mock('@/lib/community-ownership', () => ({
  getApprovedCommunityOwnershipKeys: async () => new Set(),
}))

// 00:15 on Thursday in Singapore.
const now = new Date('2026-12-16T16:15:00Z')
const hosted = {
  id: 'run',
  slug: 'night-run',
  title: 'Night run',
  category: 'running',
  host: { handle: 'nightowls', name: 'Night Owls', email: 'host@example.com' },
  startsAt: new Date('2026-12-16T13:30:00Z'),
  endsAt: new Date('2026-12-16T17:00:00Z'),
  locationName: 'Marina Bay',
  paceOrLevel: 'All paces',
  soloFriendly: true,
  status: 'PUBLISHED',
  listedOnMap: true,
  capacity: null,
  priceCents: 0,
  rsvps: [],
}

describe('discovery sessions', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(now)
    mocks.hostedEvents.mockReset().mockResolvedValue([])
    mocks.schedule.mockReset().mockResolvedValue([])
    mocks.communities.mockReset().mockResolvedValue([])
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('keeps missing directory prices out of Free results and shows a neutral price badge', async () => {
    const row = { name: 'Morning crew', category: 'running', updatedAt: now }
    mocks.communities.mockResolvedValue([
      { ...row, slug: 'missing', priceType: null },
      { ...row, slug: 'blank', priceType: '  ' },
      { ...row, slug: 'free', priceType: 'free' },
    ])
    const { communities } = await loadLiveDirectoryData()
    expect(communities.map((c) => formatPriceBadge(c.priceType))).toEqual([
      'Check details',
      'Check details',
      'Free',
    ])
    expect(filterCommunities(communities, { free: true }).map((c) => c.slug)).toEqual(['free'])
  })

  it('uses the real start and end for live labels, with a one-hour fallback', () => {
    const start = hosted.startsAt.toISOString()
    const end = hosted.endsAt.toISOString()
    expect(getEventTimeInfo(start, +hosted.startsAt - 1, end).isHappeningNow).toBe(false)
    expect(getEventTimeInfo(start, +hosted.startsAt, end).isHappeningNow).toBe(true)
    expect(getEventTimeInfo(start, +now, end).isHappeningNow).toBe(true)
    expect(matchesTimeFilter(start, 'today', +now, end)).toBe(true)
    expect(getEventTimeInfo(start, +hosted.endsAt, end)).toMatchObject({
      isHappeningNow: false,
      isLivePulse: false,
    })
    expect(getEventTimeInfo(start, +hosted.startsAt + 3_600_000).isHappeningNow).toBe(false)
  })

  it('keeps ongoing public sessions and excludes expired, cancelled and link-only events', async () => {
    mocks.hostedEvents.mockResolvedValue([
      hosted,
      { ...hosted, id: 'cancelled', status: 'CANCELLED' },
      { ...hosted, id: 'unlisted', listedOnMap: false },
      { ...hosted, id: 'expired', startsAt: new Date(+now - 300_000), endsAt: now },
      { ...hosted, id: 'no-end', endsAt: null },
    ])
    const { liveEvents } = await loadLiveDirectoryData()
    expect(mocks.hostedEvents.mock.calls[0][0].where).toMatchObject({
      status: 'PUBLISHED',
      listedOnMap: true,
      startsAt: { lte: new Date(+now + 14 * 86_400_000) },
      OR: [{ endsAt: { gt: now } }, { endsAt: null, startsAt: { gt: new Date(+now - 3_600_000) } }],
    })
    expect(liveEvents).toHaveLength(1)
    expect(liveEvents[0]).toMatchObject({
      id: 'hosted-run',
      endsAtIso: hosted.endsAt.toISOString(),
      hostHandle: 'nightowls',
      soloFriendly: true,
      paceOrLevel: 'All paces',
    })
  })

  it('retains overnight directory sessions and a seven-day date strip without reviving linked listings', async () => {
    const session = {
      id: 'walk',
      kind: 'ONE_OFF',
      hostName: 'Walk Club',
      title: 'Moonlight walk',
      place: 'Marina Bay',
      eventDate: '2026-12-16',
      startTime: '22:30',
      endTime: '00:30',
    }
    mocks.schedule.mockResolvedValue([
      session,
      { ...session, id: 'ended', endTime: '00:15' },
      { ...session, id: 'cancelled-walk' },
      { kind: 'CANCELLATION', targetId: 'cancelled-walk', eventDate: session.eventDate },
      { ...session, id: 'linked', hostedEventId: 'unlisted' },
      { ...session, id: 'linked-by-slug', hostedEventSlug: 'cancelled' },
    ])
    const { liveEvents, scrubberDays } = await loadLiveDirectoryData()
    expect(liveEvents).toHaveLength(1)
    expect(liveEvents[0]).toMatchObject({
      id: 'walk-2026-12-16',
      endsAtIso: '2026-12-16T16:30:00.000Z',
    })
    expect(scrubberDays).toHaveLength(7)
    expect(scrubberDays[0]).toMatchObject({ label: 'Today', date: '2026-12-17' })
    expect(scrubberDays[6].date).toBe('2026-12-23')
  })

  it('respects global caps and active group holds without advertising global spots for groups', async () => {
    const groupBuckets = [
      { label: 'Social', capacity: 1 },
      { label: 'Steady', capacity: 1 },
    ]
    const confirmed = { status: 'CONFIRMED', groupLabel: 'SOCIAL' }
    const waiting = { status: 'WAITLISTED', groupLabel: 'Steady' }
    const offer = { status: 'OFFERED', groupLabel: 'Steady', expiresAt: new Date(+now + 60_000) }
    const grouped = { ...hosted, groupBuckets, rsvps: [confirmed, waiting] }
    mocks.hostedEvents.mockResolvedValue([
      { ...grouped, id: 'all-groups', rsvps: [...grouped.rsvps, offer] },
      { ...grouped, id: 'global', capacity: 1 },
      { ...grouped, id: 'open', capacity: 20 },
      { ...hosted, id: 'flat', capacity: 3, rsvps: [confirmed, waiting, offer] },
    ])
    const { liveEvents } = await loadLiveDirectoryData()
    const event = (id: string) => liveEvents.find((ev) => ev.id === 'hosted-' + id)
    expect(event('all-groups')).toMatchObject({
      groupCount: 2,
      spotsLeft: null,
      isFull: true,
      waitlistCount: 1,
      confirmedRsvpCount: 1,
    })
    expect(event('global')).toMatchObject({ spotsLeft: null, isFull: true })
    expect(event('open')).toMatchObject({ spotsLeft: null, isFull: false })
    expect(event('flat')).toMatchObject({ groupCount: 0, spotsLeft: 1, isFull: false })
  })
})
