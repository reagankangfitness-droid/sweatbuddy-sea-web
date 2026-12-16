import type { MyTicketItem } from './my-passes'
import { hasHostedEventEnded } from './hosted-event-time'

export type PassView = 'upcoming' | 'waitlist' | 'history'
export type PassState =
  | 'confirmed'
  | 'checked-in'
  | 'pending'
  | 'offered'
  | 'waiting'
  | 'attended'
  | 'ended'
  | 'closed'
  | 'cancelled'
  | 'released'
  | 'expired'
  | 'unavailable'
export type Pass = { ticket: MyTicketItem; state: PassState }

export function passState(ticket: MyTicketItem, nowMs: number): PassState {
  const { event, status, expiresAt, checkedInAt } = ticket
  if (event.status === 'CANCELLED') return 'cancelled'
  if (status === 'CANCELLED') return 'released'
  const held = status === 'PENDING_PAYMENT' || status === 'OFFERED'
  if (status === 'EXPIRED' || (held && !(expiresAt && Date.parse(expiresAt) > nowMs)))
    return 'expired'
  if (hasHostedEventEnded(event, new Date(nowMs))) {
    if (status === 'CONFIRMED') return checkedInAt ? 'attended' : 'ended'
    return 'closed'
  }
  if (event.status !== 'PUBLISHED') return 'unavailable'
  switch (status) {
    case 'CONFIRMED':
      return checkedInAt ? 'checked-in' : 'confirmed'
    case 'WAITLISTED':
      return 'waiting'
    case 'OFFERED':
      return 'offered'
    case 'PENDING_PAYMENT':
      return 'pending'
    default:
      return 'unavailable'
  }
}

export function groupPasses(tickets: MyTicketItem[], nowMs: number) {
  const views: Record<PassView, Pass[]> = { upcoming: [], waitlist: [], history: [] }
  for (const ticket of tickets) {
    const state = passState(ticket, nowMs)
    const view =
      state === 'confirmed' || state === 'checked-in' || state === 'pending'
        ? 'upcoming'
        : state === 'waiting' || state === 'offered'
          ? 'waitlist'
          : 'history'
    views[view].push({ ticket, state })
  }
  const start = (p: Pass) => Date.parse(p.ticket.event.startsAt)
  const byDate = (a: Pass, b: Pass) => start(a) - start(b)
  const deadline = (p: Pass) => (p.state === 'offered' ? Date.parse(p.ticket.expiresAt!) : Infinity)
  views.upcoming.sort(byDate)
  views.waitlist.sort((a, b) => deadline(a) - deadline(b) || byDate(a, b))
  views.history.sort((a, b) => byDate(b, a))
  return views
}

export function passPath(ticket: MyTicketItem) {
  return (
    '/e/' +
    encodeURIComponent(ticket.event.slug) +
    '/ticket/' +
    encodeURIComponent(ticket.ticketCode)
  )
}

const sg = 'Asia/Singapore'
const shortDate = new Intl.DateTimeFormat('en-SG', {
  timeZone: sg,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})
const fullDate = new Intl.DateTimeFormat('en-SG', {
  timeZone: sg,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: sg,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})
const day = (ms: number) => Math.floor((ms + 8 * 3600000) / 86400000)
export function passTime(ticket: MyTicketItem, nowMs: number) {
  const start = Date.parse(ticket.event.startsAt),
    end = ticket.event.endsAt ? Date.parse(ticket.event.endsAt) : null
  const live = start <= nowMs && !hasHostedEventEnded(ticket.event, new Date(nowMs))
  const relative = live
    ? 'In progress'
    : day(start) === day(nowMs)
      ? 'Today'
      : day(start) === day(nowMs) + 1
        ? 'Tomorrow'
        : ''
  const date = day(start) < day(nowMs) ? fullDate.format(start) : shortDate.format(start)
  const finish =
    end !== null
      ? ' – ' + (day(end) === day(start) ? '' : shortDate.format(end) + ' · ') + clock.format(end)
      : ''
  return { relative, date, time: clock.format(start) + finish }
}
export function offerDeadline(expiresAt: string, nowMs: number) {
  const until = Date.parse(expiresAt)
  return (
    (day(until) === day(nowMs) ? '' : shortDate.format(until) + ' at ') +
    clock.format(until) +
    ' SGT'
  )
}
export function directionsFor({ event }: MyTicketItem) {
  const query =
    event.latitude != null && event.longitude != null
      ? event.latitude + ',' + event.longitude
      : event.locationName + ' Singapore'
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query)
}
