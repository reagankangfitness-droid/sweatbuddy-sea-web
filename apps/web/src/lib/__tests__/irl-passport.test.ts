// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildPassportMonths,
  getIrlPassport,
  passportMonthKey,
  type PassportEvent,
} from '@/lib/irl-passport'

const findMany = vi.hoisted(() => vi.fn())
vi.mock('@/lib/prisma', () => ({ prisma: { hostedEvent: { findMany } } }))

const owner = { id: 'host', email: ' Alex_Guest@Example.org ' }
const email = 'alex_guest@example.org'
const now = new Date('2026-12-17T01:00:00Z')
const start = new Date('2026-12-12T23:30:00Z')
const after = (minutes: number) => new Date(+start + minutes * 60_000)
const scan = (address: string, at: Date | null = start, status = 'CONFIRMED') => ({
  email: address,
  checkedInAt: at,
  status,
})
function session(overrides: Partial<PassportEvent> = {}): PassportEvent {
  return {
    id: 'run',
    slug: 'morning-run',
    title: 'Sunday shakeout',
    status: 'PUBLISHED',
    startsAt: start,
    endsAt: after(90),
    category: 'running',
    locationName: 'Marina Bay',
    coverImage: '/cover.jpg',
    hostId: 'other',
    host: { clubName: 'Sunday Striders' },
    recapPhoto: null,
    rsvps: [scan(email)],
    ...overrides,
  }
}

describe('IRL Passport', () => {
  beforeEach(() => {
    findMany.mockReset().mockResolvedValue([])
  })

  it('does not query either role without a verified identity', async () => {
    for (const partial of [
      { ...owner, id: '' },
      { ...owner, email: ' ' },
    ]) {
      expect(await getIrlPassport(partial, now)).toEqual({
        currentMonth: '2026-12',
        attended: [],
        hosted: [],
      })
    }
    expect(findMany).not.toHaveBeenCalled()
  })

  it('limits both private reads and returns only permitted stamp fields, never guest identities or photo bytes', async () => {
    const photo = { hostedEventId: 'run', jpeg: 'sensitive-photo' }
    const privateGuest = {
      ...scan('guest@example.org'),
      name: 'private-name',
      ticketCode: 'secret',
    }
    const guest = session({
      recapPhoto: photo,
      slug: 'a/b',
      rsvps: [scan(email, after(15)), privateGuest],
    })
    const hosted = session({
      id: 'my/event',
      hostId: owner.id,
      recapPhoto: photo,
      rsvps: [privateGuest],
    })
    findMany.mockResolvedValue([guest, hosted])
    const data = await getIrlPassport(owner, now)
    expect(findMany).toHaveBeenCalledTimes(2)
    const [guestRead, hostRead] = findMany.mock.calls.map(([query]) => query)
    for (const query of [guestRead, hostRead]) {
      expect(query.where.status).toEqual({ in: ['PUBLISHED', 'ARCHIVED'] })
      expect(query.where.rsvps.some).toMatchObject({
        status: 'CONFIRMED',
        checkedInAt: { not: null, lte: now },
      })
      expect(query.where.rsvps.some).toEqual(query.select.rsvps.where)
      expect(query.select.rsvps.select).toEqual({ email: true, checkedInAt: true, status: true })
      expect(query.select.recapPhoto).toEqual({ select: { hostedEventId: true } })
      expect(query.take).toBeUndefined()
    }
    expect(guestRead.where.rsvps.some.email).toEqual({ equals: email, mode: 'insensitive' })
    expect(hostRead.where.hostId).toBe(owner.id)
    expect(data.attended).toMatchObject([
      {
        month: '2026-12',
        minutes: 75,
        clubs: 1,
        stamps: [
          {
            id: 'run',
            checkedInAt: after(15).toISOString(),
            minutes: 75,
            guests: 0,
            recapPhotoUrl: '/api/events/a%2Fb/recap-photo',
          },
        ],
      },
    ])
    expect(data.hosted).toMatchObject([
      {
        minutes: 90,
        people: 1,
        stamps: [
          {
            id: 'my/event',
            checkedInAt: null,
            guests: 1,
            recapPhotoUrl: '/api/host/events/my%2Fevent/recap-photo',
          },
        ],
      },
    ])
    expect(JSON.stringify(data)).not.toMatch(
      /@|sensitive-photo|private-name|secret|ticketCode|email/,
    )
  })

  it('requires an exact email, an eligible finished session and a confirmed, recorded check-in', () => {
    const bad = [
      session({ status: 'CANCELLED' }),
      session({ status: 'DRAFT' }),
      session({ endsAt: new Date(+now + 1) }),
      session({ startsAt: new Date(+now - 3_599_999), endsAt: null }),
      session({ startsAt: after(100) }),
      session({
        rsvps: [
          scan('alexXguest@example.org'),
          scan(email, null),
          scan(email, new Date(+now + 1)),
          scan(email, start, 'WAITLISTED'),
          scan(email, start, 'CANCELLED'),
        ],
      }),
    ]
    expect(buildPassportMonths(owner, 'attended', bad, now)).toEqual([])
    expect(
      buildPassportMonths(
        owner,
        'hosted',
        [
          session({ hostId: owner.id, rsvps: [scan(email), scan('guest@example.org', null)] }),
          session({ hostId: owner.id, rsvps: [scan('other@example.org', start, 'CANCELLED')] }),
        ],
        now,
      ),
    ).toEqual([])
  })

  it('clamps early scans, keeps late stamps, and uses an hour for missing end times', () => {
    const events = [
      session({ id: 'early', status: 'ARCHIVED', rsvps: [scan(email, after(-60))] }),
      session({
        id: 'late',
        startsAt: after(100),
        endsAt: after(150),
        rsvps: [scan(email, after(155))],
      }),
      session({
        id: 'fallback',
        startsAt: after(160),
        endsAt: null,
        rsvps: [scan(email, after(165))],
      }),
    ]
    const months = buildPassportMonths(owner, 'attended', events, after(220))
    expect(months).toMatchObject([
      {
        minutes: 145,
        clubs: 1,
        stamps: [
          { id: 'fallback', minutes: 55, estimatedEnd: true, endsAt: after(220).toISOString() },
          { id: 'late', minutes: 0, estimatedEnd: false },
          { id: 'early', minutes: 90, recapPhotoUrl: null },
        ],
      },
    ])
  })

  it('counts overlapping time once, keeping individual durations and the earliest valid scan', () => {
    const events = [
      session({ rsvps: [scan(email, after(25)), scan(owner.email, after(15))] }),
      session({ id: 'second', hostId: 'other2', startsAt: after(60), endsAt: after(120) }),
      session({ id: 'third', startsAt: after(20), endsAt: after(30) }),
    ]
    expect(buildPassportMonths(owner, 'attended', events, now)).toMatchObject([
      {
        minutes: 105,
        clubs: 2,
        checkIns: 3,
        stamps: [
          { minutes: 60 },
          { minutes: 10 },
          { minutes: 75, checkedInAt: after(15).toISOString() },
        ],
      },
    ])
  })

  it('deduplicates guests within a session and counts people who returned in the same month', () => {
    const [a, b, c] = ['a@club.com', 'b@club.com', 'c@club.com'].map((address) => scan(address))
    const visits = [
      session({ hostId: owner.id, rsvps: [a, scan(' A@club.com '), b, scan(email)] }),
      session({
        hostId: owner.id,
        id: 'second',
        startsAt: after(60),
        endsAt: after(120),
        rsvps: [a, c],
      }),
      session({
        hostId: owner.id,
        id: 'third',
        startsAt: after(180),
        endsAt: after(240),
        rsvps: [a],
      }),
    ]
    expect(buildPassportMonths(owner, 'hosted', visits, now)).toMatchObject([
      {
        minutes: 180,
        checkIns: 5,
        people: 3,
        returning: 1,
        stamps: [{ guests: 1 }, { guests: 2 }, { guests: 2 }],
      },
    ])
  })

  it('uses the Singapore start month across midnight and resets returning guests each month', () => {
    const jan = new Date('2026-12-31T16:00:00Z')
    const dec = new Date(+jan - 30 * 60_000)
    const end = new Date(+jan + 3_600_000)
    expect(passportMonthKey(jan)).toBe('2027-01')
    expect(passportMonthKey(new Date(+jan - 1))).toBe('2026-12')
    const base = { hostId: owner.id, rsvps: [scan('a@club.com', dec)], endsAt: null }
    const months = buildPassportMonths(
      owner,
      'hosted',
      [
        session({ ...base, id: 'dec', startsAt: dec }),
        session({ ...base, id: 'jan', startsAt: jan }),
      ],
      end,
    )
    expect(months).toMatchObject([
      { month: '2027-01', minutes: 30, people: 1, returning: 0 },
      { month: '2026-12', minutes: 60, people: 1, returning: 0 },
    ])
  })
})
