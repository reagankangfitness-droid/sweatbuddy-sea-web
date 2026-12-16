import { cache } from 'react'
import { prisma } from '@/lib/prisma'
import { hasHostedEventEnded } from '@/lib/hosted-event-time'
import {
  computeCapacityStats,
  computeGroupBucketStats,
  formatSgd,
  formatSgEventDateTime,
  parseEventGroupBuckets,
  sanitizeCoverImageUrl,
} from '@/lib/hosted-events'
import { isPosterCover } from '@/lib/poster-studio'
import { sanitizeInstagramHandle, sanitizeStravaUrl } from '@/lib/host-trust-shared'

async function findListedHost(handle: string) {
  return prisma.host.findUnique({
    where: { handle },
    select: {
      id: true,
      handle: true,
      name: true,
      clubName: true,
      homeArea: true,
      bio: true,
      instagram: true,
      stravaUrl: true,
      events: {
        where: { status: 'PUBLISHED', listedOnMap: true },
        orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
        select: {
          title: true,
          slug: true,
          category: true,
          startsAt: true,
          endsAt: true,
          locationName: true,
          coverImage: true,
          capacity: true,
          priceCents: true,
          groupBuckets: true,
          paceOrLevel: true,
          soloFriendly: true,
          rsvps: {
            where: { status: { in: ['CONFIRMED', 'PENDING_PAYMENT', 'OFFERED'] } },
            select: { status: true, expiresAt: true, groupLabel: true },
          },
        },
      },
    },
  })
}

type ListedSession = NonNullable<Awaited<ReturnType<typeof findListedHost>>>['events'][number]

export function profileSession(event: ListedSession, now: Date) {
  const past = hasHostedEventEnded(event, now)
  const { dateLabel, timeLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
  const active = event.rsvps.filter(
    (r) =>
      r.status === 'CONFIRMED' ||
      ((r.status === 'PENDING_PAYMENT' || r.status === 'OFFERED') &&
        r.expiresAt &&
        r.expiresAt > now),
  )
  const { spotsLeft, isFull } = computeCapacityStats(event.capacity, active.length)
  const groups = computeGroupBucketStats(parseEventGroupBuckets(event.groupBuckets), active, now)
  const full = isFull || (groups.length > 0 && groups.every((g) => g.isFull))
  return {
    title: event.title,
    slug: event.slug,
    category: event.category,
    location: event.locationName,
    cover: sanitizeCoverImageUrl(event.coverImage),
    startsAt: event.startsAt.toISOString(),
    dateLabel,
    timeLabel,
    price: formatSgd(event.priceCents),
    past,
    ongoing: !past && event.startsAt <= now,
    soloFriendly: event.soloFriendly,
    pace: event.paceOrLevel,
    full: !past && full,
    groupCount: groups.length,
    spotsLeft: past || groups.length ? null : spotsLeft,
  }
}

export type ProfileSession = ReturnType<typeof profileSession>
export interface ProfilePhoto {
  src: string
  title: string
  slug: string
  date: string
}

export function profilePhotos(sessions: ProfileSession[]): ProfilePhoto[] {
  const upcoming = sessions.filter((s) => !s.past)
  const past = sessions.filter((s) => s.past).reverse()
  // Keep the first session's thumbnail distinct from the masthead when possible.
  const candidates =
    upcoming.length > 1 ? [...upcoming.slice(1), upcoming[0], ...past] : [...upcoming, ...past]
  const seen = new Set<string>()
  const photos: ProfilePhoto[] = []
  for (const s of candidates) {
    if (!s.cover || isPosterCover(s.cover) || seen.has(s.cover)) continue
    seen.add(s.cover)
    photos.push({ src: s.cover, slug: s.slug, title: s.title, date: s.dateLabel })
    if (photos.length === 8) break
  }
  return photos
}

// Metadata and the visible profile share one request-scoped, read-only lookup.
export const getPublicHostProfile = cache(async (rawHandle: string) => {
  const handle = rawHandle.trim().toLowerCase()
  if (!handle) return null
  const host = await findListedHost(handle)
  if (!host?.handle) return null
  const now = new Date()
  const sessions = host.events.map((event) => profileSession(event, now))
  const displayName = host.clubName?.trim() || host.name?.trim() || '@' + host.handle
  const instagram = sanitizeInstagramHandle(host.instagram)
  const stravaUrl = sanitizeStravaUrl(host.stravaUrl)
  return {
    id: host.id,
    handle: host.handle,
    displayName,
    isClub: Boolean(host.clubName?.trim()),
    organizer: host.name?.trim() && host.name.trim() !== displayName ? host.name.trim() : null,
    homeArea: host.homeArea?.trim(),
    bio: host.bio?.trim(),
    instagram,
    stravaUrl,
    upcoming: sessions.filter((s) => !s.past),
    past: sessions.filter((s) => s.past).reverse(),
    photos: profilePhotos(sessions),
  }
})
