// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadClubSchedule } from '@/lib/club-schedule'
import { club } from './fixtures/directory'

const db = vi.hoisted(() => ({
  directory: vi.fn(),
  hosted: vi.fn(),
  grants: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    directoryReport: { findMany: db.grants },
    hostedEvent: { findMany: db.hosted },
    directorySession: { findMany: db.directory },
  },
}))

const now = new Date('2026-12-17T00:15:00+08:00')
const event = {
  id: 'social',
  slug: 'social',
  title: 'Social run',
  communitySlug: club.slug,
  status: 'PUBLISHED',
  listedOnMap: true,
  category: 'running',
  startsAt: new Date('2027-01-23T07:00:00+08:00'),
  endsAt: null,
  locationName: 'East Coast',
  host: { email: 'owner@example.com', name: 'Owner', handle: 'brisk' },
  coverImage: '/running.jpg',
  priceCents: 650,
  capacity: 2,
  rsvps: [
    { status: 'CONFIRMED', groupLabel: 'Easy' },
    { status: 'OFFERED', groupLabel: 'Fast', expiresAt: new Date(+now + 60_000) },
    { status: 'WAITLISTED', groupLabel: 'Easy' },
  ],
}
const walk = {
  id: 'walk',
  title: 'Night walk',
  kind: 'ONE_OFF',
  communitySlug: club.slug,
  place: 'The park',
  eventDate: '2026-12-16',
  startTime: '22:30',
  endTime: '00:30',
  sourceUrl: 'https://example.org/signup',
}
const weekly = {
  ...walk,
  id: 'weekly',
  kind: 'RECURRING',
  weekday: 'thu',
  eventDate: null,
  startTime: '19:00',
  endTime: '20:00',
}

describe('club schedule', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(now)
    db.directory.mockReset().mockResolvedValue([])
    db.grants.mockReset().mockResolvedValue([{ reporterEmail: 'Owner@Example.com' }])
    db.hosted.mockReset().mockResolvedValue([])
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('selects the next six approved club events without a global date cap or personal details', async () => {
    db.hosted.mockResolvedValue([event])
    const { events, nowMs } = await loadClubSchedule(club)
    expect(nowMs).toBe(+now)
    expect(db.grants.mock.calls[0][0].where).toEqual({
      communitySlug: club.slug,
      issueType: 'claim_club',
      status: 'APPROVED',
    })
    const query = db.hosted.mock.calls[0][0]
    expect(query).toMatchObject({
      where: {
        communitySlug: club.slug,
        host: { email: { in: ['owner@example.com'], mode: 'insensitive' } },
        status: 'PUBLISHED',
        listedOnMap: true,
        OR: [{ endsAt: { gt: now } }, { endsAt: null, startsAt: { gt: new Date(+now - 3600000) } }],
      },
      orderBy: { startsAt: 'asc' },
      take: 6,
    })
    expect(query.where.startsAt).toBeUndefined()
    expect(query.select.rsvps.select).toEqual({ status: true, groupLabel: true, expiresAt: true })
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({
      source: 'hosted',
      clubSlug: club.slug,
      hostedEventSlug: 'social',
      priceCents: 650,
      coverImage: '/running.jpg',
      isFull: true,
      spotsLeft: 0,
      waitlistCount: 1,
      confirmedRsvpCount: 1,
    })
    expect(JSON.stringify(events)).not.toContain('owner@example.com')
    expect(events[0]).not.toHaveProperty('rsvps')
  })

  it('does not leak unrelated, unlisted, cancelled, expired or unapproved events', async () => {
    db.hosted.mockResolvedValue([
      { ...event, id: 'revoked', host: { ...event.host, email: 'former@example.com' } },
      { ...event, id: 'other-club', communitySlug: 'other' },
      { ...event, id: 'private', listedOnMap: false },
      { ...event, id: 'cancelled', status: 'CANCELLED' },
      { ...event, id: 'past', startsAt: new Date(+now - 3600000) },
    ])
    expect((await loadClubSchedule(club)).events).toEqual([])
    db.grants.mockResolvedValue([])
    db.hosted.mockClear()
    expect((await loadClubSchedule(club)).events).toEqual([])
    expect(db.hosted).not.toHaveBeenCalled()
  })

  it('combines ongoing group sessions and the next seven Singapore dates in order', async () => {
    db.hosted.mockResolvedValue([
      {
        ...event,
        startsAt: new Date(+now - 4000000),
        endsAt: new Date(+now + 900000),
        groupBuckets: [
          { label: 'Easy', capacity: 1 },
          { label: 'Fast', capacity: 1 },
        ],
        capacity: 20,
      },
    ])
    db.directory.mockResolvedValue([
      weekly,
      walk,
      { ...walk, id: 'last-day', eventDate: '2026-12-23' },
      { ...walk, id: 'next-week', eventDate: '2026-12-24' },
    ])
    const { events } = await loadClubSchedule(club)
    expect(events.map((row) => row.id)).toEqual([
      'walk-2026-12-16',
      'hosted-social',
      'weekly-2026-12-17',
      'last-day-2026-12-23',
    ])
    expect(events[0]).toMatchObject({
      externalUrl: walk.sourceUrl,
      endsAtIso: '2026-12-16T16:30:00.000Z',
    })
    expect(events[1]).toMatchObject({ groupCount: 2, spotsLeft: null, isFull: true })
    expect(events[2].externalUrl).toBe(club.primaryJoinUrl)
  })

  it('respects both cancellation kinds, pauses, links and the latest confirmation date', async () => {
    const verified = new Date('2026-12-14T00:00:00Z')
    db.directory.mockResolvedValue([
      { ...walk, confirmedAt: verified },
      weekly,
      { ...walk, id: 'ended', endTime: '00:15' },
      { ...walk, id: 'linked', hostedEventId: 'hidden' },
      { ...weekly, id: 'paused', pausedUntil: '2026-12-19' },
      { kind: 'CANCELLATION', eventDate: walk.eventDate, targetId: walk.id },
      { kind: 'CANCELLATION', eventDate: '2026-12-17', targetId: weekly.id },
    ])
    const result = await loadClubSchedule({ ...club, lastVerifiedAt: '2026-12-12T12:00:00Z' })
    expect(db.directory.mock.calls[0][0].where).toEqual({
      communitySlug: club.slug,
      status: 'LIVE',
    })
    expect(result.events).toEqual([])
    expect(result.freshestConfirmedIso).toBe(verified.toISOString())
    const newer = '2026-12-15T00:00:00.000Z'
    expect((await loadClubSchedule({ ...club, lastVerifiedAt: newer })).freshestConfirmedIso).toBe(
      newer,
    )
  })

  it('keeps available listings when either source fails and invents no dates', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    db.grants.mockRejectedValueOnce(new Error('unavailable'))
    db.directory.mockResolvedValueOnce([walk])
    expect((await loadClubSchedule(club)).events.map((e) => e.source)).toEqual(['directory'])
    db.directory.mockRejectedValueOnce(new Error('unavailable'))
    db.hosted.mockResolvedValueOnce([event])
    const result = await loadClubSchedule(club)
    expect(result.events.map((e) => e.source)).toEqual(['hosted'])
    expect(result.freshestConfirmedIso).toBeNull()
  })
})
