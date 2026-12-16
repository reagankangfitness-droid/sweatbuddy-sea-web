// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { clubLinks, clubPhotos } from '@/lib/club-page'
import { club, session } from './fixtures/directory'

describe('club page content', () => {
  it('keeps the attributed club cover first and only adds distinct public photos from that club', () => {
    const source = { ...club, slug: 'bishan-parkrun', coverImage: '/images/lead.jpg' }
    const photo = session('coffee', { clubSlug: source.slug, coverImage: '/images/coffee.jpg' })
    const result = clubPhotos(source, [
      { ...photo, coverImage: source.coverImage },
      photo,
      photo,
      { ...photo, clubSlug: 'other', coverImage: '/images/other.jpg' },
      { ...photo, hostedEventSlug: null, coverImage: '/images/not-hosted.jpg' },
      { ...photo, coverImage: 'poster:clubhouse-olive:sans' },
    ])
    expect(result.map((p) => p.src)).toEqual(['/images/lead.jpg', '/images/coffee.jpg'])
    expect(result[0].credit?.label).toBe('parkrun Singapore')
    expect(result[1].eventSlug).toBe('coffee')
    expect(result[1].date).toContain('17 Dec')
  })
  it('does not invent a photo, platform or destination for missing club information', () => {
    expect(clubPhotos(club, [])).toEqual([])
    expect(
      clubLinks({ ...club, primaryJoinUrl: 'https://www.sweatbuddies.co/', websiteUrl: 'invalid' }),
    ).toEqual([])
  })
  it('keeps primary links first and de-duplicates official destinations', () => {
    const result = clubLinks({
      ...club,
      websiteUrl: club.primaryJoinUrl + '/',
      instagramHandle: '@coffee',
      telegramUrl: 'https://t.me/coffee',
    })
    expect(result.map((l) => l.label)).toEqual(['Website', 'Instagram', 'Telegram'])
    expect(result[1].href).toBe('https://www.instagram.com/coffee/')
    expect(clubLinks({ ...club, primaryJoinUrl: '/h/runners' })[0]).toEqual({
      label: 'Host profile',
      href: '/h/runners',
    })
  })
})
