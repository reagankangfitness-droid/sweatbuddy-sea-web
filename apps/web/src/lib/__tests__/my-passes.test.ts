// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getMyPasses } from '@/lib/my-passes'

const db = vi.hoisted(() => ({ findMany: vi.fn(), count: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ prisma: { eventRsvp: db } }))
vi.mock('@/lib/event-ticket-email', () => ({
  sendHostedEventTicketEmail: vi.fn(),
  sendWaitlistOfferEmail: vi.fn(),
}))

const now = new Date('2026-12-17T01:30:00.000Z')
const future = new Date(+now + 86_400_000)
const email = 'alex_guest@example.com'
const session = {
  id: 'morning',
  title: 'Morning run',
  slug: 'morning-run',
  category: 'running',
  priceCents: 1500,
  startsAt: future,
  endsAt: null,
  latitude: 1.278,
  longitude: 103.85,
  locationName: 'Marina Bay',
  coverImage: '/run.jpg',
  status: 'PUBLISHED',
  host: { name: 'Chris', clubName: 'Dawn runners', handle: 'dawn-runners' },
}
const rsvp = {
  id: 'one',
  ticketCode: 'PRIVATE-ONE',
  name: 'Alex',
  email: 'Alex_guest@Example.com',
  hostedEvent: session,
  status: 'CONFIRMED',
  createdAt: new Date(+now - 60_000),
  checkedInAt: null,
  amountCents: 1500,
  expiresAt: null,
  groupLabel: 'Social',
  goingSolo: true,
  feedback: null,
}

describe('getMyPasses', () => {
  beforeEach(() => {
    db.findMany.mockReset().mockResolvedValue([])
    db.count.mockReset().mockResolvedValue(2)
  })

  it('does not issue an unscoped read for a blank owner', async () => {
    expect(await getMyPasses('  ', now)).toEqual([])
    expect(db.findMany).not.toHaveBeenCalled()
  })

  it('requires the exact signed-in email and exposes only the guest’s pass fields', async () => {
    db.findMany.mockResolvedValue([
      {
        ...rsvp,
        id: 'another',
        email: 'alexXguest@example.com',
        ticketCode: 'WRONG',
        status: 'WAITLISTED',
      },
      {
        ...rsvp,
        phone: 'private',
        waiverIp: 'private',
        stripeCheckoutSessionId: 'secret',
        feedback: { id: 'feedback', privateNote: 'private' },
        checkedInAt: now,
      },
    ])
    const passes = await getMyPasses(' Alex_GUEST@example.com ', now)
    const query = db.findMany.mock.calls[0][0]
    expect(query.where.email).toEqual({ equals: email, mode: 'insensitive' })
    expect(query.select.feedback).toEqual({ select: { id: true } })
    expect(query.select.hostedEvent.select.host.select).toEqual({
      name: true,
      clubName: true,
      handle: true,
    })
    expect(query.select.phone).toBeUndefined()
    expect(db.count).not.toHaveBeenCalled()
    expect(passes).toHaveLength(1)
    expect(passes[0]).toMatchObject({
      id: 'one',
      attendeeName: 'Alex',
      ticketCode: 'PRIVATE-ONE',
      checkedInAt: now.toISOString(),
      groupLabel: 'Social',
      hasFeedback: true,
      waitlistPosition: null,
      goingSolo: true,
      event: {
        hostName: 'Dawn runners',
        hostHandle: 'dawn-runners',
        priceCents: 1500,
        startsAt: future.toISOString(),
        endsAt: null,
        latitude: 1.278,
        longitude: 103.85,
      },
    })
    expect(JSON.stringify(passes)).not.toMatch(
      /email|WRONG|privateNote|phone|waiverIp|stripeCheckout|secret/i,
    )
  })

  it('keeps upcoming tickets in an account with more than 60 past sessions', async () => {
    const history = Array.from({ length: 70 }, (_, i) => ({
      ...rsvp,
      id: 'old-' + i,
      hostedEvent: {
        ...session,
        id: 'history-' + i,
        startsAt: new Date(+now - (i + 1) * 86400000),
      },
    }))
    db.findMany.mockResolvedValue([...history, rsvp])
    const passes = await getMyPasses(email, now)
    expect(db.findMany.mock.calls[0][0].take).toBeUndefined()
    expect(passes).toHaveLength(71)
    expect(passes.some((p) => p.ticketCode === rsvp.ticketCode && p.event.id === 'morning')).toBe(
      true,
    )
  })

  it('retains an active registration over closed attempts and shows the latest cancellation otherwise', async () => {
    const cancelled = { ...rsvp, id: 'released', status: 'CANCELLED' }
    const expired = { ...rsvp, id: 'abandoned', status: 'EXPIRED' }
    const older = { ...rsvp, createdAt: new Date(+rsvp.createdAt - 1000) }
    db.findMany.mockResolvedValue([cancelled, older])
    expect(await getMyPasses(email, now)).toMatchObject([{ id: 'one', status: 'CONFIRMED' }])
    db.findMany.mockResolvedValue([cancelled, { ...expired, createdAt: older.createdAt }])
    expect(await getMyPasses(email, now)).toMatchObject([{ id: 'released', status: 'CANCELLED' }])
    expect(db.findMany.mock.calls[0][0].orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }])
  })

  it.each(['PENDING_PAYMENT', 'OFFERED'])(
    'disables a stale %s at its exact deadline without writing',
    async (status) => {
      db.findMany.mockResolvedValue([
        { ...rsvp, status, expiresAt: now },
        { ...rsvp, status, id: 'missing', hostedEvent: { ...session, id: 'missing' } },
        {
          ...rsvp,
          status,
          id: 'live',
          expiresAt: new Date(+now + 1),
          hostedEvent: { ...session, id: 'live' },
        },
      ])
      const passes = await getMyPasses(email, now)
      expect(passes.map((p) => p.status)).toEqual(['EXPIRED', 'EXPIRED', status])
      expect(passes[0].expiresAt).toBe(now.toISOString())
      expect(db.count).not.toHaveBeenCalled()
    },
  )

  it('counts only earlier waitlisted guests in the same group, including FIFO timestamp ties', async () => {
    db.findMany.mockResolvedValue([{ ...rsvp, status: 'WAITLISTED' }])
    const [pass] = await getMyPasses(email, now)
    expect(pass.waitlistPosition).toBe(3)
    expect(db.count).toHaveBeenCalledWith({
      where: {
        hostedEventId: 'morning',
        status: 'WAITLISTED',
        groupLabel: { equals: 'Social', mode: 'insensitive' },
        OR: [
          { createdAt: { lt: rsvp.createdAt } },
          { createdAt: rsvp.createdAt, id: { lt: rsvp.id } },
        ],
      },
    })
  })

  it('only computes queue positions during open sessions, using actual ends for long sessions', async () => {
    const startsAt = new Date(+now - 4 * 3600000)
    const row = { ...rsvp, status: 'WAITLISTED', groupLabel: null }
    db.findMany.mockResolvedValue([
      { ...row, hostedEvent: { ...session, id: 'ended', startsAt, endsAt: now } },
      { ...row, hostedEvent: { ...session, id: 'no-end', startsAt } },
      { ...row, hostedEvent: { ...session, id: 'cancelled', status: 'CANCELLED' } },
      { ...row, hostedEvent: { ...session, id: 'long', startsAt, endsAt: new Date(+now + 1) } },
    ])
    const passes = await getMyPasses(email, now)
    expect(passes.map((p) => p.waitlistPosition)).toEqual([null, null, null, 3])
    expect(db.count).toHaveBeenCalledOnce()
    expect(db.count.mock.calls[0][0].where).not.toHaveProperty('groupLabel')
  })
})
