// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  account: vi.fn(),
  event: { findUnique: vi.fn() },
  rsvp: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  feedback: { upsert: vi.fn() },
}))
vi.mock('@/lib/prisma', () => ({
  prisma: { hostedEvent: mocks.event, eventRsvp: mocks.rsvp, eventFeedback: mocks.feedback },
}))
vi.mock('@/lib/host-auth', () => ({ getCurrentHost: mocks.account }))
vi.mock('@/lib/hosted-events', () => ({ generateTicketCode: () => 'SB-WALKIN' }))
vi.mock('@/lib/host-ops', () => ({ extractClientIp: () => '127.0.0.1' }))

import { POST as feedback } from '@/app/api/events/[slug]/feedback/route'
import { POST as hostWalkIn } from '@/app/api/host/events/[id]/walkin/route'
import { POST as doorWalkIn } from '@/app/api/door/[token]/walkin/route'

const event = {
  id: 'event-1',
  hostId: 'host-1',
  slug: 'test-run',
  status: 'PUBLISHED',
  requireEmergencyContact: true,
  currency: 'sgd',
  waiverText: 'Waiver',
}
const rsvp = {
  id: 'rsvp-1',
  name: 'Guest',
  email: 'guest@example.com',
  status: 'CONFIRMED',
  checkedInAt: new Date(),
  waiverAcceptedAt: new Date(),
  createdAt: new Date(),
  hostedEvent: event,
}
const request = (body: unknown) =>
  new NextRequest('https://example.com/api/test', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

beforeEach(() => {
  vi.resetAllMocks()
  mocks.account.mockResolvedValue({ id: 'host-1', email: 'guest@example.com' })
  mocks.event.findUnique.mockResolvedValue(event)
  mocks.rsvp.findUnique.mockResolvedValue(rsvp)
  mocks.rsvp.findFirst.mockResolvedValue(null)
  mocks.rsvp.updateMany.mockResolvedValue({ count: 0 })
  mocks.rsvp.create.mockImplementation(async ({ data }) => ({ ...rsvp, ...data }))
  mocks.rsvp.update.mockImplementation(async ({ data }) => ({ ...rsvp, ...data }))
  mocks.feedback.upsert.mockImplementation(async ({ update }) => ({
    id: 'feedback-1',
    updatedAt: new Date(),
    ...update,
  }))
})

describe('attendee feedback identity', () => {
  const body = { ticketCode: 'SB-ROSTER', wouldJoinAgain: true }
  const context = { params: Promise.resolve({ slug: 'test-run' }) }

  it('rejects a roster code without a verified email session', async () => {
    mocks.account.mockResolvedValue(null)
    expect((await feedback(request(body), context)).status).toBe(401)
    expect(mocks.rsvp.findUnique).not.toHaveBeenCalled()
    expect(mocks.feedback.upsert).not.toHaveBeenCalled()
  })

  it('prevents hosts or door staff from editing another attendee’s review', async () => {
    mocks.account.mockResolvedValue({ id: 'host-1', email: 'organizer@example.com' })
    expect((await feedback(request(body), context)).status).toBe(403)
    expect(mocks.feedback.upsert).not.toHaveBeenCalled()
  })

  it('allows the checked-in attendee to submit and edit feedback', async () => {
    mocks.account.mockResolvedValue({ id: 'guest-account', email: 'GUEST@example.com' })
    expect((await feedback(request(body), context)).status).toBe(200)
    expect(mocks.feedback.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { rsvpId: rsvp.id } }),
    )
  })

  it('still requires a confirmed door check-in after signing in', async () => {
    mocks.rsvp.findUnique.mockResolvedValue({ ...rsvp, checkedInAt: null })
    expect((await feedback(request(body), context)).status).toBe(403)
    expect(mocks.feedback.upsert).not.toHaveBeenCalled()
  })
})

const routes = [
  {
    label: 'host',
    post: (req: NextRequest) => hostWalkIn(req, { params: Promise.resolve({ id: 'event-1' }) }),
  },
  {
    label: 'door',
    post: (req: NextRequest) =>
      doorWalkIn(req, { params: Promise.resolve({ token: 'long-enough-door-token' }) }),
  },
]
for (const route of routes) {
  describe(`${route.label} walk-in emergency contacts`, () => {
    const body = { name: 'Guest', email: 'guest@example.com', waiverAccepted: true }
    it('rejects missing required contacts before changing any roster entries', async () => {
      expect((await route.post(request(body))).status).toBe(400)
      expect(mocks.rsvp.updateMany).not.toHaveBeenCalled()
      expect(mocks.rsvp.create).not.toHaveBeenCalled()
      expect(mocks.rsvp.update).not.toHaveBeenCalled()
    })
    it('rejects unusably short contact details', async () => {
      expect(
        (
          await route.post(
            request({ ...body, emergencyContactName: 'A', emergencyContactPhone: '123' }),
          )
        ).status,
      ).toBe(400)
      expect(mocks.rsvp.create).not.toHaveBeenCalled()
    })
    it('stores supplied emergency contacts on new guests', async () => {
      expect(
        (
          await route.post(
            request({
              ...body,
              emergencyContactName: ' Family ',
              emergencyContactPhone: ' +65 12345678 ',
            }),
          )
        ).status,
      ).toBe(201)
      expect(mocks.rsvp.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            emergencyContactName: 'Family',
            emergencyContactPhone: '+65 12345678',
          }),
        }),
      )
    })
    it('preserves valid contacts when checking in an existing guest', async () => {
      mocks.rsvp.findFirst.mockResolvedValue({
        ...rsvp,
        emergencyContactName: 'Family',
        emergencyContactPhone: '+65 12345678',
      })
      expect((await route.post(request(body))).status).toBe(200)
      expect(mocks.rsvp.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            emergencyContactName: 'Family',
            emergencyContactPhone: '+65 12345678',
          }),
        }),
      )
    })
    it('allows events that do not require emergency contacts', async () => {
      mocks.event.findUnique.mockResolvedValue({ ...event, requireEmergencyContact: false })
      expect((await route.post(request(body))).status).toBe(201)
    })
  })
}
