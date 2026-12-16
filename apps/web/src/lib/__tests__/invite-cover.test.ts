// @vitest-environment node
import { readFile } from 'node:fs/promises'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getInviteCoverDataUrl } from '../invite-cover'

afterEach(() => vi.unstubAllGlobals())

describe('photo artwork', () => {
  it('embeds a bundled WebP as a JPEG without fetching the app', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    expect(await getInviteCoverDataUrl('/images/hero/ice-bath.webp')).toMatch(
      /^data:image\/jpeg;base64,\/9j/,
    )
    expect(fetch).not.toHaveBeenCalled()
  })
  it('uses typography for missing images, posters and unsupported sources', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    for (const src of [
      null,
      '',
      '/images/missing.jpg',
      'poster:swiss-flyer:mono',
      'https://some-site.invalid/cover.jpg',
      '/api/place-photo',
      'http://utfs.io/f/a',
      'https://utfs.io/other',
    ]) {
      expect(await getInviteCoverDataUrl(src)).toBeNull()
    }
    expect(fetch).not.toHaveBeenCalled()
  })
  it.each(['https://utfs.io/f/a', 'https://example.ufs.sh/f/b'])(
    'loads a host upload on %s',
    async (src) => {
      const jpeg = await readFile('public/images/communities/running-department.jpg')
      const fetch = vi.fn().mockResolvedValue(new Response(new Uint8Array(jpeg)))
      vi.stubGlobal('fetch', fetch)
      expect(await getInviteCoverDataUrl(src)).toMatch(/^data:image\/jpeg;base64,\/9j/)
      expect(fetch).toHaveBeenCalledExactlyOnceWith(
        new URL(src),
        expect.objectContaining({ redirect: 'error', cache: 'no-store' }),
      )
    },
  )
  it('falls back for oversized, missing or broken uploads', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(new Uint8Array(4 * 1024 * 1024 + 1)))
      .mockResolvedValueOnce(new Response('not found', { status: 404 }))
      .mockResolvedValueOnce(new Response('not an image'))
      .mockRejectedValueOnce(new Error('offline'))
    vi.stubGlobal('fetch', fetch)
    for (let i = 0; i < 4; i++)
      expect(await getInviteCoverDataUrl('https://utfs.io/f/test')).toBeNull()
  })
})
