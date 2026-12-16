import { hasHostedEventEnded } from './hosted-event-time'

export type HostSessionView = 'upcoming' | 'past' | 'cancelled'

type Booking = {
  status: string
  checkedInAt: Date | string | null
  expiresAt: Date | string | null
}

export function bookingCounts(guests: Booking[], capacity: number | null, now: Date) {
  let confirmed = 0,
    checkedIn = 0,
    waiting = 0,
    pending = 0,
    offered = 0
  for (const r of guests) {
    if (r.status === 'CONFIRMED') {
      confirmed++
      if (r.checkedInAt) checkedIn++
    } else if (r.status === 'WAITLISTED') {
      waiting++
    } else if (r.expiresAt && new Date(r.expiresAt) > now) {
      if (r.status === 'PENDING_PAYMENT') pending++
      if (r.status === 'OFFERED') offered++
    }
  }
  const held = offered + pending
  return {
    confirmed,
    checkedIn,
    waiting,
    pending,
    offered,
    held,
    spotsLeft: capacity === null || capacity <= 0 ? null : Math.max(0, capacity - confirmed - held),
  }
}

export function sessionView(
  session: { status: string; startsAt: Date; endsAt: Date | null },
  now: Date,
): HostSessionView {
  if (session.status === 'CANCELLED') return 'cancelled'
  return hasHostedEventEnded(session, now) ? 'past' : 'upcoming'
}

export interface HostSessionSummary extends ReturnType<typeof bookingCounts> {
  id: string
  slug: string
  title: string
  locationName: string
  category: string
  coverImage: string | null
  listedOnMap: boolean
  startsAt: string
  dateLabel: string
  timeLabel: string
  priceLabel: string
  capacity: number | null
  view: HostSessionView
  ongoing: boolean
}
