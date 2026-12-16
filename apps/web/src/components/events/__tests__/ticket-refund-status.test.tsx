// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/lib/hosted-events', () => ({ formatSgd: () => 'S$10.00' }))
import { TicketQrCard } from '@/components/events/TicketQrCard'

const props = {
  slug: 'test-run',
  ticketCode: 'SB-TEST',
  status: 'CANCELLED',
  attendeeName: 'Guest',
  qrValue: 'https://example.com/ticket',
  priceCents: 1000,
  checkedInAt: null,
  expiresAt: null,
  waitlistPosition: null,
  promotedFromWaitlist: false,
  refundPending: true,
}

describe('ticket refund status display', () => {
  it.each(['failed', 'canceled'])('shows an explicit retry when a refund is %s', (refundStatus) => {
    const html = renderToStaticMarkup(<TicketQrCard {...props} refundStatus={refundStatus} />)
    expect(html).toContain('Your refund needs attention')
    expect(html).toContain('Retry refund')
    expect(html).not.toContain('Your refund is pending')
  })
  it('shows processing state while Stripe still has the refund pending', () => {
    const html = renderToStaticMarkup(<TicketQrCard {...props} refundStatus="pending" />)
    expect(html).toContain('Your refund is pending')
    expect(html).toContain('Check refund status')
    expect(html).not.toContain('Your refund needs attention')
  })
  it('does not show a failure banner after a refund completes', () => {
    const html = renderToStaticMarkup(
      <TicketQrCard {...props} refundPending={false} refundStatus="succeeded" />,
    )
    expect(html).not.toContain('Your refund needs attention')
    expect(html).not.toContain('Retry refund')
  })
})

describe('guest pass actions', () => {
  const reservation = { ...props, status: 'CONFIRMED', refundPending: false }

  it('shows a usable QR, group and calendar download for an active ticket', () => {
    const html = renderToStaticMarkup(<TicketQrCard {...reservation} groupLabel="Easy 5K" />)
    expect(html).toContain('Check-in QR code for Guest')
    expect(html).toContain('Easy 5K')
    expect(html).toContain('/api/events/test-run/ics')
    expect(html).toContain('download="test-run.ics"')
    expect(html).toContain('Release my spot')
    expect(html.match(/SB-TEST/g)).toHaveLength(1)
  })

  it('hides the release action after check-in or the paid cancellation deadline', () => {
    const checkedIn = renderToStaticMarkup(
      <TicketQrCard {...reservation} checkedInAt="2027-01-01T00:00:00Z" />,
    )
    const locked = renderToStaticMarkup(
      <TicketQrCard {...reservation} cancelCutoffHours={6} isPastCancelCutoff />,
    )
    const free = renderToStaticMarkup(
      <TicketQrCard {...reservation} priceCents={0} cancelCutoffHours={6} isPastCancelCutoff />,
    )
    expect(checkedIn).toContain('Checked in')
    expect(checkedIn).not.toContain('Release my spot')
    expect(locked).toContain('6-hour cancellation deadline')
    expect(locked).not.toContain('Release my spot')
    expect(free).toContain('Release my spot')
  })

  it.each([
    ['WAITLISTED', 'Leave waitlist'],
    ['OFFERED', 'Claim and pay'],
    ['PENDING_PAYMENT', 'Continue payment'],
    ['EXPIRED', 'Hold expired'],
    ['CANCELLED', 'Spot released'],
  ])('shows the right next step without an entry pass for %s', (status, action) => {
    const html = renderToStaticMarkup(
      <TicketQrCard {...reservation} status={status} waitlistPosition={4} />,
    )
    expect(html).toContain(action)
    expect(html).not.toContain('Check-in QR code')
    expect(html).not.toContain('Add to calendar')
    if (status === 'WAITLISTED') expect(html).toContain('#4')
  })

  it('never represents a cancelled session as a valid ticket, even during reconciliation', () => {
    const html = renderToStaticMarkup(<TicketQrCard {...reservation} sessionCancelled />)
    expect(html).toContain('Session cancelled')
    expect(html).not.toContain('Check-in QR code')
    expect(html).not.toContain('Add to calendar')
  })
})

describe('past booking receipts', () => {
  const history = { ...props, sessionEnded: true, refundPending: false }

  it.each([
    ['CONFIRMED', 'No check-in was recorded'],
    ['WAITLISTED', 'Waitlist closed'],
    ['OFFERED', 'Hold expired'],
    ['PENDING_PAYMENT', 'Payment unconfirmed'],
    ['EXPIRED', 'Hold expired'],
    ['CANCELLED', 'Spot released'],
  ])('retires all admission and booking actions after a %s session', (status, label) => {
    const html = renderToStaticMarkup(
      <TicketQrCard {...history} status={status} waitlistPosition={4} />,
    )
    expect(html).toContain(label)
    expect(html).toContain('SB-TEST')
    expect(html).toContain('/me?view=history')
    expect(html).not.toMatch(
      /Check-in QR code|Add to calendar|#4|check availability|join the waitlist|<button/,
    )
  })

  it('links checked-in attendees to their feedback without displaying an active ticket', () => {
    const html = renderToStaticMarkup(
      <TicketQrCard {...history} status="CONFIRMED" checkedInAt="2026-12-16T00:24:00Z" />,
    )
    expect(html).toContain('Checked in')
    expect(html).toContain('8:24')
    expect(html).toContain('href="#feedback"')
    expect(html).not.toMatch(/Check-in QR code|Add to calendar|Release my spot/)
  })

  it('keeps cancellations and paid refund status visible after the session date', () => {
    const pending = renderToStaticMarkup(
      <TicketQrCard {...history} sessionCancelled refundPending refundStatus="pending" />,
    )
    expect(pending).toContain('Session cancelled')
    expect(pending).toContain('Check refund status')
    expect(pending).not.toContain('Release my spot')
    const complete = renderToStaticMarkup(<TicketQrCard {...history} refundStatus="succeeded" />)
    expect(complete).toContain('Your refund has been issued')
    expect(complete).not.toContain('Retry refund')
  })
})
