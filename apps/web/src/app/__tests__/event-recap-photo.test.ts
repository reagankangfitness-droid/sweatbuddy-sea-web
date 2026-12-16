// @vitest-environment node
import { NextRequest } from 'next/server'
import sharp from 'sharp'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as guestPhoto } from '@/app/api/events/[slug]/recap-photo/route'
import { GET as hostPhoto, POST, DELETE } from '@/app/api/host/events/[id]/recap-photo/route'
import { hasRecapPhoto } from '@/lib/recap-photo'

const mocks = vi.hoisted(() => ({
  user: vi.fn(),
  event: vi.fn(),
  limit: vi.fn(),
  photo: { findUnique: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
}))
vi.mock('@/lib/host-auth', () => ({ getCurrentHost: mocks.user }))
vi.mock('@/lib/rate-limit', () => ({ checkApiRateLimit: mocks.limit }))
vi.mock('@/lib/prisma', () => ({
  prisma: { hostedEvent: { findUnique: mocks.event }, eventRecapPhoto: mocks.photo },
}))

const event = {
  id: 'event-a',
  hostId: 'owner',
  status: 'PUBLISHED',
  startsAt: new Date('2020-01-01T08:00:00Z'),
  endsAt: null,
  rsvps: [{ email: 'guest@example.org' }],
}
const host = { params: Promise.resolve({ id: event.id }) }
const guest = { params: Promise.resolve({ slug: 'coffee-run' }) }
const request = (method = 'GET', query = '') =>
  new NextRequest('https://example.org/photo' + query, { method })
const post = (file: Blob) => {
  const body = new FormData()
  body.set('photo', file, 'group.jpg')
  return POST(new NextRequest('https://example.org/photo', { method: 'POST', body }), host)
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.user.mockResolvedValue({ id: event.hostId, email: 'Guest@example.org' })
  mocks.event.mockResolvedValue(event)
  mocks.limit.mockResolvedValue(null)
  mocks.photo.findUnique.mockResolvedValue({ jpeg: Buffer.from([1, 2, 3]) })
})

describe('private session photo', () => {
  it('permits only a signed-in attendee with a matching confirmed check-in', async () => {
    mocks.user.mockResolvedValueOnce(null)
    expect((await guestPhoto(request(), guest)).status).toBe(401)
    expect(mocks.event).not.toHaveBeenCalled()
    for (const invalid of [
      null,
      { ...event, rsvps: [] },
      { ...event, rsvps: [{ email: 'someone@example.org' }] },
    ]) {
      mocks.event.mockResolvedValueOnce(invalid)
      expect((await guestPhoto(request(), guest)).status).toBe(404)
    }
    expect(mocks.event).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { slug: 'coffee-run' },
        select: expect.objectContaining({
          rsvps: {
            where: {
              email: { equals: 'guest@example.org', mode: 'insensitive' },
              checkedInAt: { not: null },
              status: 'CONFIRMED',
            },
            select: { email: true },
          },
        }),
      }),
    )
    expect(mocks.photo.findUnique).not.toHaveBeenCalled()
  })

  it('keeps both inline and downloaded photos private', async () => {
    const inline = await guestPhoto(request(), guest)
    expect(inline.headers.get('content-disposition')).toMatch(/^inline/)
    const download = await hostPhoto(request('GET', '?download=1'), host)
    expect(download.headers.get('content-disposition')).toMatch(/^attachment/)
    for (const response of [inline, download]) {
      expect(response.status).toBe(200)
      expect(response.headers.get('cache-control')).toBe('private, no-store')
      expect(response.headers.get('cross-origin-resource-policy')).toBe('same-origin')
      expect(response.headers.get('content-type')).toBe('image/jpeg')
      expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([1, 2, 3])
    }
  })

  it('blocks cancelled and unfinished sessions and lets the owner remove a cancelled photo', async () => {
    for (const invalid of [
      { ...event, startsAt: new Date('2099-01-01') },
      { ...event, status: 'CANCELLED' },
    ]) {
      mocks.event.mockResolvedValue(invalid)
      expect((await guestPhoto(request(), guest)).status).toBe(404)
      expect((await hostPhoto(request(), host)).status).toBe(404)
      expect((await POST(request('POST'), host)).status).toBe(404)
    }
    expect(mocks.photo.findUnique).not.toHaveBeenCalled()
    expect(mocks.photo.upsert).not.toHaveBeenCalled()
    expect((await DELETE(request('DELETE'), host)).status).toBe(200)
    expect(mocks.photo.deleteMany).toHaveBeenCalledWith({ where: { hostedEventId: event.id } })
  })

  it('allows only the organiser to replace, retrieve or remove a host photo', async () => {
    mocks.user.mockResolvedValue({ id: 'someone' })
    expect((await hostPhoto(request(), host)).status).toBe(404)
    expect((await POST(request('POST'), host)).status).toBe(404)
    expect((await DELETE(request('DELETE'), host)).status).toBe(404)
    expect(mocks.photo.upsert).not.toHaveBeenCalled()
    expect(mocks.photo.findUnique).not.toHaveBeenCalled()
    expect(mocks.photo.deleteMany).not.toHaveBeenCalled()
  })

  it('resizes and re-encodes a single file, dropping device metadata and retaining just one photo per event', async () => {
    const png = await sharp({
      create: { width: 2400, height: 1200, channels: 3, background: '#d0c0b0' },
    })
      .withMetadata({ orientation: 6 })
      .png()
      .toBuffer()
    const response = await post(new Blob([new Uint8Array(png)], { type: 'image/png' }))
    expect(await response.json()).toEqual({ ok: true })
    expect(mocks.limit).toHaveBeenCalledTimes(2)
    const { where, create, update } = mocks.photo.upsert.mock.calls[0][0]
    expect(where).toEqual({ hostedEventId: event.id })
    expect(create).toEqual({ hostedEventId: event.id, jpeg: update.jpeg })
    const meta = await sharp(update.jpeg).metadata()
    expect(meta).toMatchObject({ format: 'jpeg', width: 960, height: 1920 })
    expect(meta.exif).toBeUndefined()
    expect(meta.orientation).toBeUndefined()
  })

  it('rejects invalid, oversized and rate-limited uploads without replacing the group photo', async () => {
    expect((await post(new Blob(['not a photo'], { type: 'image/jpeg' }))).status).toBe(400)
    expect(
      (await post(new Blob([new Uint8Array(5 * 1024 * 1024)], { type: 'image/jpeg' }))).status,
    ).toBe(413)
    mocks.limit.mockResolvedValueOnce(new Response(null, { status: 429 }))
    expect((await POST(request('POST'), host)).status).toBe(429)
    expect(mocks.photo.upsert).not.toHaveBeenCalled()
  })

  it('keeps the recap usable before migration and hides missing photos', async () => {
    mocks.photo.findUnique.mockResolvedValueOnce(null)
    expect((await hostPhoto(request(), host)).status).toBe(404)
    mocks.photo.findUnique.mockRejectedValue({ code: 'P2021' })
    expect(await hasRecapPhoto(event.id)).toBe(false)
    expect(mocks.photo.findUnique).toHaveBeenLastCalledWith({
      where: { hostedEventId: event.id },
      select: { hostedEventId: true },
    })
    expect((await guestPhoto(request(), guest)).status).toBe(503)
  })
})
