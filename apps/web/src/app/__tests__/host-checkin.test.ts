// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  host: vi.fn(),
  transaction: vi.fn(),
  lock: vi.fn(),
  update: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({ prisma: { $transaction: mocks.transaction } }))
vi.mock('@/lib/host-auth', () => ({ getCurrentHost: mocks.host }))

import { PATCH } from '@/app/api/host/events/[id]/rsvps/[rsvpId]/checkin/route'

function checkIn(checkedIn?: boolean) {
  return PATCH(
    new NextRequest('https://example.com/api/host/events/event-1/rsvps/guest-1/checkin', {
      method: 'PATCH',
      body: checkedIn === undefined ? undefined : JSON.stringify({ checkedIn }),
    }),
    { params: Promise.resolve({ id: 'event-1', rsvpId: 'guest-1' }) },
  )
}

const published = [{ status: 'PUBLISHED' }]
const confirmed = { status: 'CONFIRMED', checkedInAt: null }
const arrival = new Date('2026-12-15T11:00:00.000Z')

beforeEach(() => {
  vi.resetAllMocks()
  mocks.host.mockResolvedValue({ id: 'host-1' })
  mocks.transaction.mockImplementation((fn) =>
    fn({ $queryRaw: mocks.lock, eventRsvp: { update: mocks.update } }),
  )
})

describe('host check-in', () => {
  it('requires host authentication before accessing attendance', async () => {
    mocks.host.mockResolvedValue(null)
    expect((await checkIn(true)).status).toBe(401)
    expect(mocks.transaction).not.toHaveBeenCalled()
  })

  it('hides events that do not belong to this host', async () => {
    mocks.lock.mockResolvedValueOnce([])
    expect((await checkIn(true)).status).toBe(404)
    expect(mocks.lock).toHaveBeenCalledTimes(1)
    expect(mocks.update).not.toHaveBeenCalled()
  })

  it('hides guests from another event', async () => {
    mocks.lock.mockResolvedValueOnce(published).mockResolvedValueOnce([])
    expect((await checkIn(true)).status).toBe(404)
    expect(mocks.update).not.toHaveBeenCalled()
  })

  it.each(['CANCELLED', 'ARCHIVED'])('rejects a %s session', async (status) => {
    mocks.lock.mockResolvedValueOnce([{ status }])
    expect((await checkIn(true)).status).toBe(409)
    expect(mocks.lock).toHaveBeenCalledTimes(1)
    expect(mocks.update).not.toHaveBeenCalled()
  })

  it.each(['WAITLISTED', 'OFFERED', 'PENDING_PAYMENT', 'CANCELLED', 'EXPIRED'])(
    'rejects a %s RSVP',
    async (status) => {
      mocks.lock
        .mockResolvedValueOnce(published)
        .mockResolvedValueOnce([{ status, checkedInAt: null }])
      expect((await checkIn(true)).status).toBe(409)
      expect(mocks.update).not.toHaveBeenCalled()
    },
  )

  it('locks the owned event and its guest in cancellation order before check-in', async () => {
    mocks.lock.mockResolvedValueOnce(published).mockResolvedValueOnce([confirmed])
    const response = await checkIn(true)
    const [[eventQuery, ...eventArgs], [guestQuery, ...guestArgs]] = mocks.lock.mock.calls
    expect(eventQuery.join('?')).toMatch(/hosted_events WHERE id = \? AND host_id = \? FOR SHARE/)
    expect(eventArgs).toEqual(['event-1', 'host-1'])
    expect(guestQuery.join('?')).toMatch(/WHERE id = \? AND hosted_event_id = \? FOR UPDATE/)
    expect(guestArgs).toEqual(['guest-1', 'event-1'])
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: 'guest-1' },
      data: { checkedInAt: expect.any(Date) },
      select: { id: true },
    })
    expect(await response.json()).toEqual({
      ok: true,
      id: 'guest-1',
      checkedInAt: mocks.update.mock.calls[0][0].data.checkedInAt.toISOString(),
    })
  })

  it('keeps the first arrival time on repeated check-in', async () => {
    mocks.lock
      .mockResolvedValueOnce(published)
      .mockResolvedValueOnce([{ ...confirmed, checkedInAt: arrival }])
    expect(await (await checkIn(true)).json()).toEqual({
      ok: true,
      id: 'guest-1',
      checkedInAt: arrival.toISOString(),
    })
    expect(mocks.update).not.toHaveBeenCalled()
  })

  it.each([false, undefined])('undoes attendance with checkedIn = %s', async (requested) => {
    mocks.lock
      .mockResolvedValueOnce(published)
      .mockResolvedValueOnce([{ ...confirmed, checkedInAt: arrival }])
    expect(await (await checkIn(requested)).json()).toEqual({
      ok: true,
      id: 'guest-1',
      checkedInAt: null,
    })
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { checkedInAt: null } }),
    )
  })

  it('still toggles a guest in when the request has no body', async () => {
    mocks.lock.mockResolvedValueOnce(published).mockResolvedValueOnce([confirmed])
    expect((await (await checkIn()).json()).checkedInAt).toEqual(expect.any(String))
    expect(mocks.update).toHaveBeenCalledOnce()
  })
})
