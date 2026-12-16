import { describe, expect, it, vi } from 'vitest'
import { getHostRecapStats, summariseRecap } from '../host-recap'

const findMany = vi.hoisted(() => vi.fn())
vi.mock('@/lib/prisma', () => ({ prisma: { eventRsvp: { findMany } } }))

const checkedIn = {
  status: 'CONFIRMED',
  checkedInAt: new Date('2026-12-12T00:00:00Z'),
  feedback: { wouldJoinAgain: true, vibeTags: ['great-pacing'] },
}

describe('organiser recap statistics', () => {
  it('returns counts of zero and no tags for an empty session', () => {
    expect(summariseRecap([])).toEqual({
      booked: 0,
      attended: 0,
      responses: 0,
      wouldReturn: 0,
      tags: [],
    })
  })

  it('counts only confirmed bookings and only accepts feedback with a verified check-in', () => {
    const rows = [
      checkedIn,
      { ...checkedIn, checkedInAt: null },
      { ...checkedIn, checkedInAt: checkedIn.checkedInAt.toISOString(), feedback: null },
      { ...checkedIn, feedback: { wouldJoinAgain: false, vibeTags: [] } },
      ...['CANCELLED', 'WAITLISTED', 'OFFERED', 'PENDING_PAYMENT', 'EXPIRED'].map((status) => ({
        ...checkedIn,
        status,
      })),
    ]
    expect(summariseRecap(rows)).toEqual({
      booked: 4,
      attended: 3,
      responses: 2,
      wouldReturn: 1,
      tags: [{ slug: 'great-pacing', label: 'Great pacing', count: 1 }],
    })
  })

  it('ranks known tags by distinct responses, preserving form order for ties', () => {
    const a = {
      ...checkedIn,
      feedback: {
        wouldJoinAgain: false,
        vibeTags: ['great-pacing', 'unknown', 'beginner-safe', 'great-pacing', 'solo-friendly'],
      },
    }
    const b = {
      ...checkedIn,
      feedback: { wouldJoinAgain: true, vibeTags: ['unknown', 'great-pacing'] },
    }
    const tags = [
      { slug: 'great-pacing', label: 'Great pacing', count: 2 },
      { slug: 'solo-friendly', label: 'Solo-friendly', count: 1 },
      { slug: 'beginner-safe', label: 'Beginner-safe', count: 1 },
    ]
    expect(summariseRecap([a, b]).tags).toEqual(tags)
    expect(summariseRecap([b, a]).tags).toEqual(tags)
  })

  it('selects only attendance and structured feedback for the requested session', async () => {
    findMany.mockResolvedValueOnce([checkedIn])
    expect(await getHostRecapStats('event-1')).toEqual(summariseRecap([checkedIn]))
    expect(findMany).toHaveBeenCalledExactlyOnceWith({
      where: { hostedEventId: 'event-1', status: 'CONFIRMED' },
      select: {
        status: true,
        checkedInAt: true,
        feedback: { select: { wouldJoinAgain: true, vibeTags: true } },
      },
    })
  })
})
