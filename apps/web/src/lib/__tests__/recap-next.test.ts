// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getRecapNext, getHostRecapNext } from '@/lib/recap-next'

const db = vi.hoisted(() => ({
  hostedEvent: { findFirst: vi.fn() },
  host: { findUnique: vi.fn() },
  directoryReport: { findFirst: vi.fn() },
  eventRsvp: { findMany: vi.fn() },
}))
vi.mock('@/lib/prisma', () => ({ prisma: db }))

const now = new Date('2026-12-16T01:00:00Z')
const source = {
  id: 'past',
  hostId: 'host',
  category: 'running',
  seriesId: 'weekly',
  communitySlug: 'striders',
}
const owner = 'runner_one@example.org'
const next = {
  id: 'upcoming',
  slug: 'next-run',
  title: 'Sunday 5K',
  category: 'running',
  locationName: 'Marina Bay',
  startsAt: new Date('2026-12-20T00:00:00Z'),
  endsAt: null,
  coverImage: '/images/hero/run-club.jpg',
  priceCents: 0,
  capacity: 2,
  groupBuckets: [],
  rsvps: [{ groupLabel: 'Social', status: 'CONFIRMED', expiresAt: null }],
}
const pass = {
  ticketCode: 'SB-MINE',
  email: owner.toUpperCase(),
  status: 'CONFIRMED',
  expiresAt: null,
}

describe('getRecapNext', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(now)
    vi.resetAllMocks()
    db.hostedEvent.findFirst.mockResolvedValue(next)
    db.eventRsvp.findMany.mockResolvedValue([])
    db.host.findUnique.mockResolvedValue({ email: 'host@example.org' })
    db.directoryReport.findFirst.mockResolvedValue(null)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('links organisers to the same recommendation without reading guest tickets', async () => {
    const result = await getHostRecapNext(source)
    expect(result).toMatchObject({ id: 'upcoming', title: 'Sunday 5K', isFull: false })
    expect(result).not.toHaveProperty('passHref')
    expect(result).not.toHaveProperty('rsvps')
    expect(db.eventRsvp.findMany).not.toHaveBeenCalled()
  })

  it('never queries private passes without an owner or an eligible session', async () => {
    expect(await getRecapNext(source, '  ')).toBeNull()
    expect(db.hostedEvent.findFirst).not.toHaveBeenCalled()
    db.hostedEvent.findFirst.mockResolvedValue(null)
    expect(await getRecapNext({ ...source, seriesId: null, communitySlug: null }, owner)).toBeNull()
    expect(db.hostedEvent.findFirst).toHaveBeenCalledTimes(1)
    expect(db.hostedEvent.findFirst.mock.calls[0][0].where).toMatchObject({ category: 'running' })
    expect(db.eventRsvp.findMany).not.toHaveBeenCalled()
  })

  it('prefers the next repeat and projects only listed guest fields, without roster or contact data', async () => {
    const result = await getRecapNext(source, owner)
    expect(db.hostedEvent.findFirst).toHaveBeenCalledTimes(1)
    const query = db.hostedEvent.findFirst.mock.calls[0][0]
    expect(query.where).toEqual({
      id: { not: 'past' },
      hostId: 'host',
      seriesId: 'weekly',
      startsAt: { gt: now },
      status: 'PUBLISHED',
      listedOnMap: true,
    })
    expect(query.orderBy).toEqual([{ startsAt: 'asc' }, { id: 'asc' }])
    expect(query.select.rsvps).toEqual({
      where: {
        OR: [
          { status: 'CONFIRMED' },
          { status: { in: ['PENDING_PAYMENT', 'OFFERED'] }, expiresAt: { gt: now } },
        ],
      },
      select: { groupLabel: true, status: true, expiresAt: true },
    })
    expect(result).toEqual({
      slug: 'next-run',
      title: 'Sunday 5K',
      category: 'running',
      locationName: 'Marina Bay',
      startsAt: next.startsAt.toISOString(),
      endsAt: null,
      coverImage: next.coverImage,
      priceCents: 0,
      isFull: false,
      passHref: null,
      passStatus: null,
    })
  })

  it('falls back to the same activity and only uses another activity when club approval is current', async () => {
    db.hostedEvent.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null)
    expect(await getRecapNext(source, owner)).toBeNull()
    expect(db.hostedEvent.findFirst).toHaveBeenCalledTimes(2)
    expect(db.hostedEvent.findFirst.mock.calls[1][0].where).toMatchObject({
      hostId: 'host',
      category: 'running',
      listedOnMap: true,
    })
    expect(db.directoryReport.findFirst.mock.calls[0][0].where).toMatchObject({
      status: 'APPROVED',
      communitySlug: 'striders',
      reporterEmail: { equals: 'host@example.org' },
    })
    db.directoryReport.findFirst.mockResolvedValue({ id: 'grant' })
    db.hostedEvent.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...next, category: 'yoga' })
    expect(await getRecapNext({ ...source, seriesId: null }, owner)).toMatchObject({
      category: 'yoga',
    })
    expect(db.hostedEvent.findFirst.mock.calls[3][0].where).toMatchObject({
      hostId: 'host',
      communitySlug: 'striders',
      listedOnMap: true,
    })
  })

  it('honours the session cap and all full groups, including current holds', async () => {
    const grouped = {
      ...next,
      capacity: null,
      groupBuckets: [
        { label: 'Social', capacity: 1 },
        { label: 'Fast', capacity: 1 },
      ],
    }
    db.hostedEvent.findFirst
      .mockResolvedValueOnce({ ...next, capacity: 1 })
      .mockResolvedValueOnce(grouped)
      .mockResolvedValueOnce({
        ...grouped,
        rsvps: [
          ...next.rsvps,
          { groupLabel: 'fast', status: 'OFFERED', expiresAt: new Date(+now + 60000) },
        ],
      })
    expect((await getRecapNext(source, owner))?.isFull).toBe(true)
    expect((await getRecapNext(source, owner))?.isFull).toBe(false)
    expect((await getRecapNext(source, owner))?.isFull).toBe(true)
  })

  it('checks the exact owner, ignores expired and cancelled passes and links an active waitlist entry', async () => {
    const closed = [
      { ...pass, email: 'runnerXone@example.org', ticketCode: 'OTHER' },
      { ...pass, status: 'CANCELLED', ticketCode: 'CLOSED' },
      { ...pass, status: 'OFFERED', expiresAt: now },
      { ...pass, status: 'PENDING_PAYMENT' },
    ]
    db.eventRsvp.findMany
      .mockResolvedValueOnce(closed)
      .mockResolvedValueOnce([...closed, { ...pass, status: 'WAITLISTED' }])
    expect(await getRecapNext(source, owner)).toMatchObject({ passHref: null, passStatus: null })
    expect(await getRecapNext(source, ' ' + owner.toUpperCase() + ' ')).toMatchObject({
      passHref: '/e/next-run/ticket/SB-MINE',
      passStatus: 'WAITLISTED',
    })
    expect(db.eventRsvp.findMany.mock.calls[1][0]).toMatchObject({
      where: { hostedEventId: 'upcoming', email: { equals: owner, mode: 'insensitive' } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    })
  })

  it.each(['CONFIRMED', 'OFFERED', 'PENDING_PAYMENT'])(
    'returns an active %s pass instead of asking the owner to book again',
    async (status) => {
      db.eventRsvp.findMany.mockResolvedValue([
        { ...pass, status, expiresAt: new Date(+now + 60000) },
      ])
      expect(await getRecapNext(source, owner)).toMatchObject({
        passHref: '/e/next-run/ticket/SB-MINE',
        passStatus: status,
      })
    },
  )
})
