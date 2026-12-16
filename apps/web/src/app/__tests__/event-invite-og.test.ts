// @vitest-environment node
import sharp from 'sharp'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET } from '../api/events/[slug]/og/route'

const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }))
vi.mock('@/lib/hosted-events', async (read) => ({
  ...(await read<typeof import('@/lib/hosted-events')>()),
  getPublicHostedEventBySlug: lookup,
}))
vi.mock('@/lib/prisma', () => ({ prisma: {} }))
const sample = {
  title: 'Easy social run + coffee',
  status: 'PUBLISHED',
  listedOnMap: true,
  category: 'running',
  startsAt: '2026-12-16T23:30:00.000Z',
  endsAt: '2026-12-17T01:00:00.000Z',
  coverImage: '/images/communities/running-department.jpg',
  priceCents: 0,
  hostName: 'Sunday Striders',
  locationName: 'Marina Barrage — Green Roof Courtyard',
}
const card = () =>
  GET(new Request('http://localhost/api/events/sample/og'), {
    params: Promise.resolve({ slug: 'sample' }),
  })
afterEach(() => {
  lookup.mockReset()
})

describe('chat link previews', () => {
  it('does not offer an image for missing or unpublished events', async () => {
    lookup.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...sample, status: 'ARCHIVED' })
    expect((await card()).status).toBe(404)
    expect((await card()).status).toBe(404)
  })
  it('renders a compact 1200 × 630 photographic invite from the local cover', async () => {
    lookup.mockResolvedValue(sample)
    const response = await card()
    expect(response.headers.get('content-type')).toBe('image/jpeg')
    const bytes = await response.arrayBuffer()
    expect(await sharp(bytes).metadata()).toMatchObject({
      width: 1200,
      height: 630,
      format: 'jpeg',
    })
    expect(bytes.byteLength).toBeLessThan(500_000)
  })
  it('keeps link-only posters out of public caches and does not bake guest details or changing spot counts into the image', async () => {
    const event = {
      ...sample,
      listedOnMap: false,
      coverImage: 'poster:swiss-flyer:mono',
      title: 'Fitness'.repeat(18),
      hostName: 'An unusually long club name '.repeat(5),
      locationName: 'Public park '.repeat(18),
    }
    lookup
      .mockResolvedValueOnce({
        ...event,
        confirmedCount: 19,
        spotsLeft: 1,
        recentAttendees: [{ firstName: 'Alex' }],
      })
      .mockResolvedValueOnce({
        ...event,
        confirmedCount: 20,
        spotsLeft: 0,
        isFull: true,
        recentAttendees: [{ firstName: 'Jamie' }],
      })
    const first = await card()
    expect(first.headers.get('cache-control')).toBe('private, no-store')
    const png = Buffer.from(await first.arrayBuffer())
    expect(await sharp(png).metadata()).toMatchObject({ width: 1200, height: 630, format: 'png' })
    expect(png.equals(Buffer.from(await (await card()).arrayBuffer()))).toBe(true)
  })
})
