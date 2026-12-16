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
