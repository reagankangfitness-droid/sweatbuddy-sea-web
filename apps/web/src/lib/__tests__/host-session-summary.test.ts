import { describe, it, expect } from 'vitest'
import { sessionView, bookingCounts } from '../host-session-summary'

const now = new Date('2026-12-16T01:00:00Z')
const event = {
  status: 'PUBLISHED',
  startsAt: new Date('2026-12-15T20:00:00Z'),
  endsAt: new Date('2026-12-16T02:00:00Z'),
}
const guest = { status: 'CONFIRMED', checkedInAt: null, expiresAt: null }
describe('session dashboard', () => {
  it('keeps a long event in upcoming until its actual end', () => {
    expect(sessionView(event, now)).toBe('upcoming')
    expect(sessionView(event, event.endsAt)).toBe('past')
  })
  it('uses a one-hour fallback when an end time was omitted', () => {
    const session = { ...event, startsAt: new Date('2026-12-16T00:00:00Z'), endsAt: null }
    expect(sessionView(session, new Date(now.getTime() - 1))).toBe('upcoming')
    expect(sessionView(session, now)).toBe('past')
  })
  it('puts cancelled sessions in their own view regardless of timing', () => {
    expect(sessionView({ ...event, status: 'CANCELLED' }, now)).toBe('cancelled')
    expect(sessionView({ ...event, status: 'CANCELLED' }, event.endsAt)).toBe('cancelled')
  })
  it('uses identical booking totals on the server and the guest list', () => {
    const rows = [
      guest,
      { ...guest, checkedInAt: now },
      { ...guest, status: 'WAITLISTED' },
      { ...guest, status: 'OFFERED', expiresAt: event.endsAt },
      { ...guest, status: 'PENDING_PAYMENT', expiresAt: event.endsAt },
      { ...guest, status: 'CANCELLED', checkedInAt: now },
      { ...guest, status: 'PENDING_PAYMENT', expiresAt: now },
      { ...guest, status: 'OFFERED', expiresAt: event.startsAt },
      { ...guest, status: 'EXPIRED' },
    ]
    const counts = {
      confirmed: 2,
      checkedIn: 1,
      waiting: 1,
      pending: 1,
      offered: 1,
      held: 2,
      spotsLeft: 1,
    }
    expect(bookingCounts(rows, 5, now)).toEqual(counts)
    expect(bookingCounts(JSON.parse(JSON.stringify(rows)), 5, now)).toEqual(counts)
  })
  it('distinguishes unlimited sessions from full and overbooked sessions', () => {
    expect(bookingCounts([guest], null, now).spotsLeft).toBeNull()
    expect(bookingCounts([guest], 0, now).spotsLeft).toBeNull()
    expect(bookingCounts([guest], 1, now).spotsLeft).toBe(0)
    expect(bookingCounts([guest, guest], 1, now).spotsLeft).toBe(0)
  })
})
