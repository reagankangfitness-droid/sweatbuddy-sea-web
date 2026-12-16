// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
const lookup = vi.hoisted(() => vi.fn())
vi.mock('@/lib/prisma', () => ({ prisma: { host: { findUnique: lookup } } }))
import { getPublicHostProfile, profileSession, profilePhotos } from '@/lib/public-host-profile'

const now = new Date('2026-12-16T02:00:00Z')
const later = new Date('2026-12-16T03:00:00Z')
const confirmed = { status: 'CONFIRMED', expiresAt: null, groupLabel: 'steady' }
const session: Parameters<typeof profileSession>[0] = {
  title: 'Sunday jog',
  slug: 'sunday-jog',
  category: 'running',
  startsAt: later,
  endsAt: null,
  locationName: 'Marina Bay',
  coverImage: '/images/hero/run-club.jpg',
  priceCents: 0,
  capacity: 4,
  groupBuckets: null,
  paceOrLevel: 'Easy',
  soloFriendly: true,
  rsvps: [confirmed],
}
describe('public profile session cards', () => {
  it('reserves spots for current holds and ignores stale offers, waitlists and cancellations', () => {
    const card = profileSession(
      {
        ...session,
        rsvps: [
          confirmed,
          { ...confirmed, status: 'PENDING_PAYMENT', expiresAt: later },
          { ...confirmed, status: 'OFFERED', expiresAt: later },
          { ...confirmed, status: 'PENDING_PAYMENT', expiresAt: now },
          { ...confirmed, status: 'OFFERED', expiresAt: null },
          { ...confirmed, status: 'CANCELLED' },
          { ...confirmed, status: 'WAITLISTED' },
        ],
      },
      now,
    )
    expect(card).toMatchObject({ price: 'Free', spotsLeft: 1, full: false, past: false })
    expect(card).not.toHaveProperty('rsvps')
  })
  it('shows a waitlist when groups are full, even without a global limit', () => {
    const groupBuckets = [
      { label: 'Steady', capacity: 1 },
      { label: 'Social', capacity: 1 },
    ]
    const partial = { ...session, capacity: null, groupBuckets }
    expect(profileSession(partial, now)).toMatchObject({
      full: false,
      groupCount: 2,
      spotsLeft: null,
    })
    const held = { status: 'OFFERED', groupLabel: 'SOCIAL', expiresAt: later }
    expect(profileSession({ ...partial, rsvps: [confirmed, held] }, now)).toMatchObject({
      full: true,
    })
    expect(profileSession({ ...partial, capacity: 1 }, now).full).toBe(true)
    expect(
      profileSession(
        {
          ...partial,
          groupBuckets: [...groupBuckets, { label: 'Open' }],
          rsvps: [confirmed, held],
        },
        now,
      ).full,
    ).toBe(false)
  })
  it('uses the session’s end time and hides booking hints when it is over', () => {
    const long = {
      ...session,
      capacity: 1,
      priceCents: 1250,
      startsAt: new Date('2026-12-15T21:00:00Z'),
      endsAt: later,
    }
    expect(profileSession(long, now)).toMatchObject({ ongoing: true, full: true, price: 'S$12.50' })
    expect(profileSession(long, later)).toMatchObject({
      past: true,
      ongoing: false,
      full: false,
      spotsLeft: null,
    })
    expect(profileSession({ ...long, endsAt: null }, now).past).toBe(true)
  })
  it('deduplicates photography, excludes posters and rejects invalid cover paths', () => {
    const a = profileSession(session, now)
    const b = profileSession({ ...session, coverImage: '/images/hero-2.jpg' }, now)
    const poster = profileSession({ ...session, coverImage: 'poster:swiss-flyer:sans' }, now)
    const invalid = profileSession({ ...session, coverImage: 'data:text/plain,example' }, now)
    expect(invalid.cover).toBeNull()
    expect(profilePhotos([a, b, poster, invalid, a]).map((photo) => photo.src)).toEqual([
      b.cover,
      a.cover,
    ])
    expect(profilePhotos([poster])).toEqual([])
  })
})

describe('profile lookup', () => {
  it('queries only public sessions and returns no host credentials or attendee details', async () => {
    lookup.mockResolvedValueOnce({
      id: 'host-1',
      handle: 'sunday',
      clubName: 'Sunday Striders',
      name: 'Jamie Lim',
      bio: 'Hey there',
      instagram: '@sunday',
      stravaUrl: 'https://other.invalid/clubs/123',
      homeArea: 'Singapore',
      email: 'hidden@example.invalid',
      phone: 'private phone',
      stripeAccountId: 'payment access',
      events: [
        { ...session, doorToken: 'private key', rsvps: [{ ...confirmed, email: 'private guest' }] },
      ],
    })
    const profile = await getPublicHostProfile(' Sunday ')
    const query = lookup.mock.calls.at(-1)?.[0]
    expect(query.where).toEqual({ handle: 'sunday' })
    expect(query.select.events.where).toEqual({ status: 'PUBLISHED', listedOnMap: true })
    expect(query.select.events.select.rsvps.select).toEqual({
      status: true,
      expiresAt: true,
      groupLabel: true,
    })
    expect(query.select).not.toHaveProperty('email')
    expect(query.select.events.select).not.toHaveProperty('doorToken')
    expect(profile).toMatchObject({
      displayName: 'Sunday Striders',
      organizer: 'Jamie Lim',
      instagram: 'sunday',
      stravaUrl: null,
    })
    expect(JSON.stringify(profile)).not.toMatch(/hidden@example|private|payment access/)
  })
  it('renders a new host without a club, cover or social accounts', async () => {
    lookup.mockResolvedValueOnce({
      id: 'host-2',
      handle: 'first',
      clubName: null,
      name: null,
      events: [],
    })
    expect(await getPublicHostProfile('first')).toMatchObject({
      displayName: '@first',
      organizer: null,
      photos: [],
      upcoming: [],
      past: [],
    })
  })
  it('declines unknown handles', async () => {
    lookup.mockResolvedValueOnce(null)
    expect(await getPublicHostProfile('missing')).toBeNull()
    expect(await getPublicHostProfile(' ')).toBeNull()
  })
})
