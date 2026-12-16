// @vitest-environment node
import QRCode from 'qrcode'
import sharp from 'sharp'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET } from '../api/events/[slug]/story/route'

const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }))
vi.mock('@/lib/hosted-events', async (read) => ({
  ...(await read<typeof import('@/lib/hosted-events')>()),
  getPublicHostedEventBySlug: lookup,
}))
vi.mock('@/lib/prisma', () => ({ prisma: {} }))

const sample = {
  slug: 'social-run',
  title: 'Easy social run + coffee',
  status: 'PUBLISHED',
  listedOnMap: true,
  category: 'running',
  startsAt: '2099-12-16T23:30:00.000Z',
  endsAt: '2099-12-17T01:00:00.000Z',
  coverImage: '/images/communities/running-department.jpg',
  priceCents: 0,
  hostName: 'Sunday Striders',
  locationName: 'Marina Barrage — Green Roof Courtyard',
  isFull: false,
  groupBuckets: [],
}

const story = (query = '') =>
  GET(new Request('http://localhost/api/events/social-run/story' + query), {
    params: Promise.resolve({ slug: sample.slug }),
  })

async function readStory(response: Response) {
  expect(response.status).toBe(200)
  expect(response.headers.get('content-type')).toBe('image/png')
  expect(response.headers.get('cache-control')).toBe('private, no-store')
  const image = Buffer.from(await response.arrayBuffer())
  expect(await sharp(image).metadata()).toMatchObject({ width: 1080, height: 1920, format: 'png' })
  return image
}

afterEach(() => {
  lookup.mockReset()
  vi.restoreAllMocks()
})

describe('Instagram Story exports', () => {
  it('rejects missing, cancelled, unpublished and ended sessions', async () => {
    for (const event of [
      null,
      { ...sample, status: 'CANCELLED' },
      { ...sample, status: 'DRAFT' },
      { ...sample, startsAt: '2001-01-01T10:00:00Z', endsAt: '2001-01-01T11:00:00Z' },
    ]) {
      lookup.mockResolvedValueOnce(event)
      expect((await story()).status).toBe(404)
    }
  })

  it(
    'renders distinct photo and flyer layouts with only the guest RSVP URL in both QR codes',
    { timeout: 15000 },
    async () => {
      lookup.mockResolvedValue(sample)
      const qr = vi.spyOn(QRCode, 'toDataURL')
      const photo = await story('?style=photo')
      expect(photo.headers.get('x-invite-cover')).toBe('photo')
      expect(photo.headers.get('content-disposition')).toBeNull()
      const photoImage = await readStory(photo)
      const flyer = await story('?style=flyer&download=1')
      expect(flyer.headers.get('content-disposition')).toBe(
        'attachment; filename="social-run-story.png"',
      )
      expect(flyer.headers.get('x-invite-cover')).toBe('photo')
      const flyerImage = await readStory(flyer)
      expect(flyerImage.equals(photoImage)).toBe(false)
      expect(qr).toHaveBeenCalledTimes(2)
      for (const [url] of qr.mock.calls) {
        expect(url).toMatch(/^https?:\/\/[^/]+\/e\/social-run$/)
      }
    },
  )

  it('provides a usable graphic when a link-only session has lost its cover', async () => {
    lookup.mockResolvedValue({
      ...sample,
      listedOnMap: false,
      coverImage: '/images/missing-cover.jpg',
    })
    const response = await story()
    expect(response.headers.get('x-invite-cover')).toBe('fallback')
    await readStory(response)
  })
})
