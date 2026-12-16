// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({
  account: vi.fn(),
  rsvp: vi.fn(),
  feedback: vi.fn(),
  cutoff: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: { eventRsvp: { findUnique: mocks.rsvp }, eventFeedback: { findUnique: mocks.feedback } },
}))
vi.mock('@/lib/host-auth', () => ({ getCurrentHost: mocks.account }))
vi.mock('@/lib/hosted-events', () => ({
  computeCancelCutoffState: mocks.cutoff,
  formatSgEventDateTime: () => ({ dateLabel: 'Monday', timeLabel: '8am' }),
  formatSgd: () => 'Free',
  getAppBaseUrl: () => 'https://example.com',
}))
vi.mock('@/lib/hosted-event-waitlist', () => ({
  getWaitlistPosition: vi.fn(),
  reconcileAndBackfillEvent: vi.fn(),
}))
vi.mock('@/components/directory/SiteHeader', () => ({ SiteHeader: () => null }))
vi.mock('@/components/directory/SiteFooter', () => ({ SiteFooter: () => null }))
vi.mock('@/components/events/TicketQrCard', () => ({ TicketQrCard: () => null }))
vi.mock('@/components/events/SessionFeedbackCard', () => ({ SessionFeedbackCard: () => null }))
vi.mock('@/components/host/HostLoginForm', () => ({ HostLoginForm: () => null }))
import TicketPage from '@/app/e/[slug]/ticket/[ticketCode]/page'

const serialize = (value: unknown) =>
  JSON.stringify(value, (key, item) => (key === 'type' || key.startsWith('_') ? undefined : item))
const context = { params: Promise.resolve({ slug: 'test-run', ticketCode: 'SB-ROSTER' }) }
beforeEach(() => {
  vi.resetAllMocks()
  mocks.cutoff.mockReturnValue({ isPastCutoff: false })
  mocks.account.mockResolvedValue(null)
  mocks.rsvp.mockResolvedValue({
    id: 'rsvp-1',
    ticketCode: 'SB-ROSTER',
    email: 'guest@example.com',
    name: 'Guest',
    status: 'CONFIRMED',
    checkedInAt: new Date(),
    waiverAcceptedAt: new Date(),
    amountCents: 0,
    hostedEvent: {
      id: 'event-1',
      slug: 'test-run',
      startsAt: new Date(),
      endsAt: null,
      title: 'Run',
      locationName: 'Marina',
      priceCents: 0,
      host: { id: 'host-1', name: 'Host' },
    },
  })
  mocks.feedback.mockResolvedValue({
    wouldJoinAgain: false,
    vibeTags: [],
    privateNote: 'PRIVATE-ATTENDEE-NOTE',
  })
})

describe('ticket feedback privacy', () => {
  it('does not fetch or render private feedback for a ticket-code holder', async () => {
    const output = serialize(await TicketPage(context))
    expect(mocks.feedback).not.toHaveBeenCalled()
    expect(output).not.toContain('PRIVATE-ATTENDEE-NOTE')
    expect(output).not.toContain('guest@example.com')
    expect(output).toContain('/e/test-run/ticket/SB-ROSTER#feedback')
  })
  it('keeps feedback private from a signed-in host with a different email', async () => {
    mocks.account.mockResolvedValue({ email: 'organizer@example.com' })
    expect(serialize(await TicketPage(context))).not.toContain('PRIVATE-ATTENDEE-NOTE')
    expect(mocks.feedback).not.toHaveBeenCalled()
  })
  it('loads private feedback after the ticket owner verifies their email', async () => {
    mocks.account.mockResolvedValue({ email: 'GUEST@example.com' })
    expect(serialize(await TicketPage(context))).toContain('PRIVATE-ATTENDEE-NOTE')
    expect(mocks.feedback).toHaveBeenCalledWith(
      expect.objectContaining({ where: { rsvpId: 'rsvp-1' } }),
    )
  })
})

describe('ticket refund integration', () => {
  it('passes failed refund state and permits release after host cancellation', async () => {
    mocks.cutoff.mockReturnValue({ isPastCutoff: true })
    const ticket = await mocks.rsvp()
    mocks.rsvp.mockResolvedValue({
      ...ticket,
      refundRequestedAt: new Date(),
      refundedAt: null,
      stripeRefundStatus: 'failed',
      hostedEvent: { ...ticket.hostedEvent, status: 'CANCELLED' },
    })
    const output = serialize(await TicketPage(context))
    expect(output).toContain('"refundPending":true')
    expect(output).toContain('"refundStatus":"failed"')
    expect(output).toContain('"isPastCancelCutoff":false')
  })
})
