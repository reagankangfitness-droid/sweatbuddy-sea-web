import type { DirectoryCommunity } from './directory'
import type { LiveMapEvent } from './live-map'
import { formatJoinPlatform } from './directory-constants'
import { sanitizeCoverImageUrl } from './hosted-events'
import { getImageCredit, type ImageCredit } from './image-credits'

export interface ClubPhoto {
  src: string
  title: string
  date?: string
  eventSlug?: string
  credit?: ImageCredit | null
}

export function clubPhotos(club: DirectoryCommunity, events: LiveMapEvent[]) {
  const photos: ClubPhoto[] = []
  const seen = new Set<string>()
  function add(src: string | null, fields: Omit<ClubPhoto, 'src'>) {
    const safe = sanitizeCoverImageUrl(src)
    if (!safe || safe.startsWith('poster:') || seen.has(safe)) return
    seen.add(safe)
    photos.push({ src: safe, ...fields })
  }
  add(club.coverImage, { title: club.name, credit: getImageCredit(club.slug) })
  for (const event of events) {
    if (!event.hostedEventSlug || event.clubSlug !== club.slug) continue
    add(event.coverImage, {
      title: event.title,
      eventSlug: event.hostedEventSlug,
      date: new Date(event.startsAtIso).toLocaleDateString('en-SG', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Singapore',
      }),
    })
  }
  return photos
}

export type ClubLink = { label: string; href: string }
export function clubLinks(club: DirectoryCommunity) {
  const links: ClubLink[] = []
  const seen = new Set<string>()
  function add(label: string, href: string | null) {
    if (!href) return
    let url: URL
    try {
      url = new URL(href)
    } catch {
      return
    }
    if (!['http:', 'https:'].includes(url.protocol)) return
    const key = url.href.replace(/\/$/, '')
    if (seen.has(key) || /^https?:\/\/(www\.)?sweatbuddies\.co$/i.test(key)) return
    seen.add(key)
    links.push({ label, href: url.href })
  }
  if (/^\/h\/[a-z0-9_-]+$/i.test(club.primaryJoinUrl)) {
    links.push({ label: 'Host profile', href: club.primaryJoinUrl })
  } else add(formatJoinPlatform(club.joinPlatform), club.primaryJoinUrl)
  add('Website', club.websiteUrl)
  const handle = club.instagramHandle?.trim().replace(/^@/, '')
  if (handle) add('Instagram', `https://www.instagram.com/${encodeURIComponent(handle)}/`)
  add('Strava', club.stravaUrl)
  add('Telegram', club.telegramUrl)
  add('WhatsApp', club.whatsappUrl)
  return links
}
