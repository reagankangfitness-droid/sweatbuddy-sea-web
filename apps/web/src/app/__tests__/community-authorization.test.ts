// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  currentHost: vi.fn(),
  approvedOwnership: vi.fn(),
  event: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  community: { findUnique: vi.fn() },
}))
vi.mock('@/lib/prisma', () => ({
  prisma: { hostedEvent: mocks.event, community: mocks.community },
}))
vi.mock('@/lib/host-auth', () => ({ getCurrentHost: mocks.currentHost }))
vi.mock('@/lib/community-ownership', () => ({
  hasApprovedCommunityOwnership: mocks.approvedOwnership,
}))
vi.mock('@/lib/hosted-events', () => ({
  DEFAULT_WAIVER_TEXT: 'Waiver',
  computeCapacityStats: vi.fn(),
  generateEventSlug: () => 'test-session-abcd',
  parseEventGroupBuckets: () => [],
  sanitizeCoverImageUrl: () => null,
}))
vi.mock('@/lib/sg-spots', () => ({ getDefaultCoverForCategory: () => '/cover.jpg' }))

import { POST as create } from '@/app/api/host/events/route'
import { PATCH as update } from '@/app/api/host/events/[id]/route'
import { POST as duplicate } from '@/app/api/host/events/[id]/duplicate/route'

const input = {
  title: 'Social run',
  communitySlug: 'real-club',
  date: '2027-01-02',
  startTime: '08:00',
  locationName: 'Marina Bay',
  priceDollars: 0,
}
const event = {
  id: 'event-1',
  hostId: 'host-1',
  slug: 'original',
  title: 'Social run',
  communitySlug: 'real-club',
  startsAt: new Date('2027-01-02T00:00:00Z'),
  endsAt: null,
  priceCents: 0,
  groupBuckets: null,
}
const context = { params: Promise.resolve({ id: 'event-1' }) }
const request = () =>
  new NextRequest('https://example.com/api/host/events', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  })

describe('host club attribution authorization', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.currentHost.mockResolvedValue({ id: 'host-1', email: 'host@example.com' })
    mocks.approvedOwnership.mockResolvedValue(false)
    mocks.community.findUnique.mockResolvedValue({ slug: 'real-club' })
    mocks.event.findUnique.mockImplementation(async ({ where }) => (where.id ? event : null))
    mocks.event.create.mockResolvedValue({ ...event, startsAt: event.startsAt })
    mocks.event.update.mockResolvedValue(event)
  })

  it('rejects creating an event under an unowned club before writing', async () => {
    const response = await create(request())
    expect(response.status).toBe(403)
    expect(mocks.approvedOwnership).toHaveBeenCalledWith(
      { id: 'host-1', email: 'host@example.com' },
      'real-club',
    )
    expect(mocks.event.create).not.toHaveBeenCalled()
  })

  it('rejects assigning an unowned club even when the host owns the event', async () => {
    expect((await update(request(), context)).status).toBe(403)
    expect(mocks.event.update).not.toHaveBeenCalled()
  })

  it('allows an approved club owner to publish with the approved association', async () => {
    mocks.approvedOwnership.mockResolvedValue(true)
    expect((await create(request())).status).toBe(201)
    expect(mocks.event.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ hostId: 'host-1', communitySlug: 'real-club' }),
      }),
    )
  })

  it('allows standalone publishing without an ownership claim', async () => {
    const req = new NextRequest('https://example.com/api/host/events', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...input, communitySlug: '' }),
    })
    expect((await create(req)).status).toBe(201)
    expect(mocks.approvedOwnership).not.toHaveBeenCalled()
    expect(mocks.event.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ communitySlug: null }),
      }),
    )
  })

  it('drops a revoked or historical unapproved association when duplicating', async () => {
    expect((await duplicate(request(), context)).status).toBe(201)
    expect(mocks.event.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ hostId: 'host-1', communitySlug: null }),
      }),
    )
  })
})
