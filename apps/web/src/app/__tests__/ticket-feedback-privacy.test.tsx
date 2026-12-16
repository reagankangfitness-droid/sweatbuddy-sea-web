// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({
  account: vi.fn(),
  rsvp: vi.fn(),
  feedback: vi.fn(),
  photo: vi.fn(),
  next: vi.fn(),
  cutoff: vi.fn(),
  reconcile: vi.fn(),
  position: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: { eventRsvp: { findUnique: mocks.rsvp }, eventFeedback: { findUnique: mocks.feedback } },
}))
vi.mock('@/lib/recap-next', () => ({ getRecapNext: mocks.next }))
vi.mock('@/lib/recap-photo', () => ({ hasRecapPhoto: mocks.photo }))
vi.mock('@/lib/host-auth', () => ({ getCurrentHost: mocks.account }))
vi.mock('@/lib/hosted-events', () => ({
  computeCancelCutoffState: mocks.cutoff,
  formatSgEventDateTime: () => ({ dateLabel: 'Monday', timeLabel: '8am' }),
  formatSgd: () => 'Free',
  getAppBaseUrl: () => 'https://example.com',
}))
vi.mock('@/lib/hosted-event-waitlist', () => ({
  getWaitlistPosition: mocks.position,
  reconcileAndBackfillEvent: mocks.reconcile,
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
  mocks.photo.mockResolvedValue(false)
  mocks.next.mockResolvedValue(null)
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
      status: 'PUBLISHED',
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

describe('post-session recaps', () => {
  async function pastTicket() {
    const ticket = await mocks.rsvp()
    ticket.hostedEvent.startsAt = new Date(Date.now() - 7200_000)
    mocks.photo.mockResolvedValue(true)
    mocks.next.mockResolvedValue({ passHref: '/e/next/ticket/SB-PRIVATE-NEXT' })
    return ticket
  }
  it('only includes the group photo and next pass for the verified checked-in owner', async () => {
    await pastTicket()
    for (const viewer of [null, { email: 'other@example.com' }]) {
      mocks.account.mockResolvedValue(viewer)
      const output = serialize(await TicketPage(context))
      expect(output).not.toContain('SB-PRIVATE-NEXT')
      expect(output).not.toContain('PRIVATE-ATTENDEE-NOTE')
      expect(output).not.toContain('"hasPhoto":true')
    }
    expect(mocks.photo).not.toHaveBeenCalled()
    expect(mocks.next).not.toHaveBeenCalled()
    mocks.account.mockResolvedValue({ email: 'GUEST@example.com' })
    const output = serialize(await TicketPage(context))
    expect(output).toContain('SB-PRIVATE-NEXT')
    expect(output).toContain('"hasPhoto":true')
    expect(mocks.photo).toHaveBeenCalledWith('event-1')
    expect(mocks.next).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'event-1' }),
      'guest@example.com',
    )
  })
  it('keeps recap data off live, cancelled and unchecked passes', async () => {
    mocks.account.mockResolvedValue({ email: 'guest@example.com' })
    await TicketPage(context)
    const ticket = await pastTicket()
    mocks.rsvp.mockResolvedValue({ ...ticket, checkedInAt: null })
    await TicketPage(context)
    mocks.rsvp.mockResolvedValue({
      ...ticket,
      hostedEvent: { ...ticket.hostedEvent, status: 'CANCELLED' },
    })
    await TicketPage(context)
    expect(mocks.photo).not.toHaveBeenCalled()
    expect(mocks.next).not.toHaveBeenCalled()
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

describe('ticket detail timing', () => {
  it('keeps a long session active until the explicit end time', async () => {
    const ticket = await mocks.rsvp()
    mocks.rsvp.mockResolvedValue({
      ...ticket,
      checkedInAt: null,
      hostedEvent: {
        ...ticket.hostedEvent,
        startsAt: new Date(Date.now() - 4 * 3600_000),
        endsAt: new Date(Date.now() + 3600_000),
      },
    })
    const output = serialize(await TicketPage(context))
    expect(output).toContain('You’re in!')
    expect(output).toContain('"passesHref":"/me"')
    expect(output).toContain('"sessionEnded":false')
    expect(output).toContain('https://example.com/e/test-run/ticket/SB-ROSTER')
  })

  it('retains the owner’s feedback and receipt when the default one-hour session ends', async () => {
    mocks.account.mockResolvedValue({ email: 'GUEST@example.com' })
    const ticket = await mocks.rsvp()
    mocks.rsvp.mockResolvedValue({
      ...ticket,
      hostedEvent: { ...ticket.hostedEvent, startsAt: new Date(Date.now() - 3600_000) },
    })
    const output = serialize(await TicketPage(context))
    expect(output).toContain('You attended')
    expect(output).toContain('PRIVATE-ATTENDEE-NOTE')
    expect(output).toContain('Ticket price')
    expect(output).toContain('"sessionEnded":true')
    expect(output).toContain('"passesHref":"/me?view=history"')
    expect(output).toContain('"qrValue":""')
    expect(output).not.toContain('Get directions')
  })

  it('does not backfill or look up a past waitlist when reading its history', async () => {
    const ticket = await mocks.rsvp()
    mocks.rsvp.mockResolvedValue({
      ...ticket,
      status: 'WAITLISTED',
      checkedInAt: null,
      hostedEvent: { ...ticket.hostedEvent, startsAt: new Date(Date.now() - 7200_000) },
    })
    const output = serialize(await TicketPage(context))
    expect(output).toContain('Session ended')
    expect(output).toContain('"passesHref":"/me?view=history"')
    expect(mocks.reconcile).not.toHaveBeenCalled()
    expect(mocks.position).not.toHaveBeenCalled()
  })

  it('returns an active waiting guest to the waitlist', async () => {
    const ticket = await mocks.rsvp()
    mocks.rsvp.mockResolvedValue({ ...ticket, status: 'WAITLISTED', checkedInAt: null })
    mocks.position.mockResolvedValue(2)
    const output = serialize(await TicketPage(context))
    expect(output).toContain('"passesHref":"/me?view=waitlist"')
    expect(output).toContain('"waitlistPosition":2')
    expect(mocks.reconcile).toHaveBeenCalledOnce()
  })

  it('does not admit guests to an archived future session', async () => {
    const ticket = await mocks.rsvp()
    mocks.rsvp.mockResolvedValue({
      ...ticket,
      checkedInAt: null,
      hostedEvent: { ...ticket.hostedEvent, status: 'ARCHIVED' },
    })
    const output = serialize(await TicketPage(context))
    expect(output).toContain('Session unavailable')
    expect(output).toContain('"qrValue":""')
    expect(output).toContain('"passesHref":"/me?view=history"')
    expect(output).not.toContain('Get directions')
  })

  it('closes a stale offer when reconciliation returns no valid deadline', async () => {
    const ticket = await mocks.rsvp()
    mocks.rsvp.mockResolvedValue({
      ...ticket,
      checkedInAt: null,
      status: 'OFFERED',
      expiresAt: null,
    })
    const output = serialize(await TicketPage(context))
    expect(output).toContain('Your hold expired')
    expect(output).toContain('"status":"EXPIRED"')
    expect(output).toContain('"passesHref":"/me?view=history"')
  })
})
