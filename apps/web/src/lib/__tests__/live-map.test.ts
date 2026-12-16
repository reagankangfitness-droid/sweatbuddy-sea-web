import { describe, expect, it } from 'vitest'
import type { DirectoryCommunity } from '@/lib/directory'
import {
  buildLiveMapEvents,
  formatDistanceKm,
  getActivityShortLabel,
  getEventTimeInfo,
  getSportVisualMeta,
  haversineKm,
  isWithinBounds,
  matchesTimeFilter,
  resolveSgVenueCoordinates,
  SG_CORRIDORS,
} from '@/lib/live-map'
import type { SessionOccurrence } from '@/lib/weekly-sessions'

const SAMPLE_CLUB: DirectoryCommunity = {
  id: 'club-1',
  slug: 'running-department',
  name: 'Running Department',
  description: 'Weekly Singapore run club.',
  category: 'running',
  region: 'marina-bay',
  usualArea: 'Marina Bay',
  meetingPoint: 'Marina Bay Waterfront',
  usualSchedule: 'Wed 7:00 PM',
  scheduleDays: ['wed'],
  scheduleTimeOfDay: ['evening'],
  paceOrLevel: 'All paces',
  priceType: 'free',
  priceDetails: 'Free',
  beginnerFriendly: true,
  soloFriendly: true,
  bestFor: null,
  whatToExpect: null,
  vibeTags: [],
  joinPlatform: 'telegram',
  primaryJoinUrl: 'https://t.me/runningdept',
  websiteUrl: null,
  instagramHandle: null,
  stravaUrl: null,
  telegramUrl: 'https://t.me/runningdept',
  whatsappUrl: null,
  sourceUrl: null,
  sourceLabel: 'Official',
  lastVerifiedAt: null,
  coverImage: '/banner/run-club.jpg',
  latitude: 1.2834,
  longitude: 103.8607,
  isActive: true,
  moderationStatus: 'LIVE',
  updatedAt: '2026-12-10T00:00:00.000Z',
}

describe('Live Singapore map helpers', () => {
  it('resolves known Singapore venues to accurate island coordinates', () => {
    const barrage = resolveSgVenueCoordinates('Marina Barrage Green Roof')
    expect(barrage.latitude).toBeGreaterThan(1.27)
    expect(barrage.latitude).toBeLessThan(1.29)
    expect(barrage.longitude).toBeGreaterThan(103.86)
    expect(barrage.longitude).toBeLessThan(103.88)

    const ecp = resolveSgVenueCoordinates('Parkland Green, East Coast Park')
    expect(ecp.longitude).toBeGreaterThan(103.89)
  })

  it('computes haversine distances and formats meters vs kilometers', () => {
    // Marina Bay to East Coast Park (~5.5 km)
    const km = haversineKm(1.2834, 103.8607, 1.3008, 103.9082)
    expect(km).toBeGreaterThan(4.5)
    expect(km).toBeLessThan(7)

    expect(formatDistanceKm(0.42)).toBe('400m')
    expect(formatDistanceKm(2.34)).toBe('2.3 km')
  })

  it('classifies live/today/tomorrow/weekend time windows accurately in SGT', () => {
    // Thu 2026-12-10 16:00 SGT (08:00 UTC)
    const nowMs = new Date('2026-12-10T08:00:00.000Z').getTime()

    const tonightIso = '2026-12-10T11:00:00.000Z' // Thu 19:00 SGT (+3h)
    const tonightInfo = getEventTimeInfo(tonightIso, nowMs)
    expect(tonightInfo.isToday).toBe(true)
    expect(tonightInfo.isLivePulse).toBe(true)
    expect(tonightInfo.relativeLabel).toContain('In 3h')
    expect(matchesTimeFilter(tonightIso, 'today', nowMs)).toBe(true)
    expect(matchesTimeFilter(tonightIso, 'tomorrow', nowMs)).toBe(false)

    const tomorrowIso = '2026-12-10T23:30:00.000Z' // Fri 07:30 SGT
    expect(matchesTimeFilter(tomorrowIso, 'tomorrow', nowMs)).toBe(true)

    const saturdayIso = '2026-12-12T00:00:00.000Z' // Sat 08:00 SGT
    expect(matchesTimeFilter(saturdayIso, 'weekend', nowMs)).toBe(true)
  })

  it('merges directory sessions and standalone hosted events without duplicates', () => {
    const occ: SessionOccurrence = {
      id: 'sess-1',
      slug: 'running-department',
      kind: 'RECURRING',
      date: '2026-12-10',
      start: '19:00',
      title: 'Thursday Marina 5K',
      place: 'Marina Barrage',
      startsAt: new Date('2026-12-10T11:00:00.000Z'),
      hostedEventId: 'hosted-1',
      hostedEventSlug: 'marina-5k-abcd',
      hostedEventPriceCents: 0,
    }

    const events = buildLiveMapEvents({
      occurrences: [occ],
      communities: [SAMPLE_CLUB],
      hostedEvents: [
        {
          id: 'hosted-1',
          slug: 'marina-5k-abcd',
          title: 'Thursday Marina 5K',
          category: 'running',
          communitySlug: 'running-department',
          startsAt: new Date('2026-12-10T11:00:00.000Z'),
          endsAt: null,
          locationName: 'Marina Barrage',
          capacity: 20,
          priceCents: 0,
          hostName: 'Running Department',
          confirmedCount: 16,
          pendingCount: 0,
          offeredCount: 0,
          waitlistCount: 0,
        },
        {
          id: 'hosted-2',
          slug: 'ecp-pilates-xyz1',
          title: 'Sunrise Mat Pilates',
          category: 'pilates',
          communitySlug: null,
          startsAt: new Date('2026-12-11T00:00:00.000Z'),
          endsAt: null,
          locationName: 'East Coast Park',
          capacity: 15,
          priceCents: 1800,
          hostName: 'Sunset Mat Crew',
          confirmedCount: 15,
          pendingCount: 0,
          offeredCount: 0,
          waitlistCount: 2,
        },
      ],
    })

    // hosted-1 bridged into occ -> deduplicated to 2 total events
    expect(events).toHaveLength(2)
    expect(events[0]?.hostedEventSlug).toBe('marina-5k-abcd')
    expect(events[0]?.spotsLeft).toBe(4)
    expect(events[1]?.hostedEventSlug).toBe('ecp-pilates-xyz1')
    expect(events[1]?.isFull).toBe(true)
    expect(events[1]?.waitlistCount).toBe(2)
  })

  it('uses current hosted details and host beacons for a linked directory session', () => {
    const occurrence: SessionOccurrence = {
      id: 'directory-old', slug: SAMPLE_CLUB.slug, kind: 'ONE_OFF', date: '2026-12-16',
      start: '19:00', title: 'Old run', place: 'Marina Barrage',
      startsAt: new Date('2026-12-16T11:00:00Z'), hostedEventId: 'event-updated', hostedEventSlug: 'updated-run',
    }
    const hostBeacon = {
      status: 'SHELTERED' as const, note: 'Meet under the shelter', reportedBy: 'Host · Crew',
      createdAt: '2026-12-16T10:00:00Z',
    }
    const events = buildLiveMapEvents({
      occurrences: [occurrence], communities: [SAMPLE_CLUB],
      hostedEvents: [{
        id: 'event-updated', slug: 'updated-run', title: 'Updated run', category: 'running',
        communitySlug: SAMPLE_CLUB.slug, startsAt: new Date('2026-12-17T01:00:00Z'), endsAt: null,
        locationName: 'Bedok Reservoir', latitude: 1.3396, longitude: 103.9245,
        capacity: 10, priceCents: 1000, hostName: 'Crew', confirmedCount: 3, pendingCount: 1, offeredCount: 0, waitlistCount: 0,
      }],
      beaconsByKey: { 'hosted-event-updated': hostBeacon },
    })
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({
      id: 'hosted-event-updated', title: 'Updated run', date: '2026-12-17', startTime: '09:00',
      place: 'Bedok Reservoir', latitude: 1.3396, longitude: 103.9245, spotsLeft: 6, latestBeacon: hostBeacon,
    })
  })

  it('does not restore a native event excluded from map discovery through a directory link', () => {
    const events = buildLiveMapEvents({
      occurrences: [{
        id: 'directory-1', slug: SAMPLE_CLUB.slug, kind: 'ONE_OFF', date: '2026-12-16', start: '19:00',
        title: 'Private run', place: 'Marina Barrage', startsAt: new Date('2026-12-16T11:00:00Z'),
        hostedEventId: 'unlisted-event', hostedEventSlug: 'private-run',
      }], communities: [SAMPLE_CLUB], hostedEvents: [],
    })
    expect(events).toEqual([])
  })

  it('hydrates live pulse counts, beacons, and filters coordinates by map bounds', () => {
    const occ: SessionOccurrence = {
      id: 'sess-2',
      slug: 'running-department',
      kind: 'RECURRING',
      date: '2026-12-10',
      start: '19:00',
      title: 'Evening 5K',
      place: 'Marina Barrage',
      startsAt: new Date('2026-12-10T11:00:00.000Z'),
    }

    const events = buildLiveMapEvents({
      occurrences: [occ],
      communities: [SAMPLE_CLUB],
      hostedEvents: [],
      pulsesByKey: {
        'sess-2-2026-12-10': {
          pulseCount: 5,
          soloCount: 2,
          recentNames: ['Alex', 'Jamie'],
        },
      },
      beaconsByKey: {
        'sess-2-2026-12-10': {
          status: 'ON_DRY',
          note: 'Clear skies at Barrage',
          reportedBy: 'Alex',
          createdAt: '2026-12-10T10:30:00.000Z',
        },
      },
    })

    expect(events[0]?.pulseCount).toBe(5)
    expect(events[0]?.soloCount).toBe(2)
    expect(events[0]?.latestBeacon?.status).toBe('ON_DRY')

    const marina = SG_CORRIDORS.find((c) => c.slug === 'marina-bay')!
    expect(
      isWithinBounds(marina.lat, marina.lng, {
        north: 1.32,
        south: 1.25,
        east: 103.9,
        west: 103.82,
      }),
    ).toBe(true)
    expect(
      isWithinBounds(1.42, 103.75, {
        north: 1.32,
        south: 1.25,
        east: 103.9,
        west: 103.82,
      }),
    ).toBe(false)
  })

  it('derives sport visual metadata and concise activity pin labels', () => {
    expect(getSportVisualMeta('running').glyph).toBe('running')
    expect(getSportVisualMeta('racquet-sports').glyph).toBe('racquet')
    expect(getSportVisualMeta('pilates').glyph).toBe('pilates')
    expect(getSportVisualMeta('social-fitness').glyph).toBe('social')

    expect(
      getActivityShortLabel({
        category: 'racquet-sports',
        title: 'Friday Night Padel Americano',
        clubName: 'The Cage',
      }),
    ).toBe('Padel')
    expect(
      getActivityShortLabel({
        category: 'racquet-sports',
        title: 'Morning Open Play',
        clubName: 'Singapore Pickleball Meetup',
      }),
    ).toBe('Pickleball')
    expect(
      getActivityShortLabel({
        category: 'running',
        title: 'Easy 5K + Coffee',
        clubName: 'Slowflo Run Club',
      }),
    ).toBe('Run')
    expect(
      getActivityShortLabel({
        category: 'pilates',
        title: 'Sunset Sculpt',
        clubName: 'Sosh Pilates',
      }),
    ).toBe('Pilates')
  })
})
