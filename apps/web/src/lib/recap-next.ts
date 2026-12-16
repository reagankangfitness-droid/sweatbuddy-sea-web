import type { HostedEvent } from '@prisma/client'
import { hasApprovedCommunityOwnership } from '@/lib/community-ownership'
import {
  computeCapacityStats,
  computeGroupBucketStats,
  parseEventGroupBuckets,
  sanitizeCoverImageUrl,
} from '@/lib/hosted-events'
import { prisma } from '@/lib/prisma'

type Source = Pick<HostedEvent, 'id' | 'hostId' | 'seriesId' | 'category' | 'communitySlug'>

export interface RecapNext {
  slug: string
  title: string
  locationName: string
  category: string
  startsAt: string
  endsAt: string | null
  coverImage: string | null
  priceCents: number
  isFull: boolean
  passHref: string | null
  passStatus: 'CONFIRMED' | 'WAITLISTED' | 'OFFERED' | 'PENDING_PAYMENT' | null
}

function liveStatus(
  row: { status: string; expiresAt: Date | null },
  now: Date,
): RecapNext['passStatus'] {
  if (row.status === 'CONFIRMED' || row.status === 'WAITLISTED') return row.status
  if (
    (row.status === 'OFFERED' || row.status === 'PENDING_PAYMENT') &&
    row.expiresAt &&
    row.expiresAt > now
  )
    return row.status
  return null
}

export type HostRecapNext = Omit<RecapNext, 'passHref' | 'passStatus'> & { id: string }

/** Same public recommendation for the host and attendees, without ticket details. */
export async function getHostRecapNext(
  event: Source,
  now = new Date(),
): Promise<HostRecapNext | null> {
  const activeHold = { status: { in: ['PENDING_PAYMENT', 'OFFERED'] }, expiresAt: { gt: now } }
  const first = (match: { seriesId: string } | { category: string } | { communitySlug: string }) =>
    prisma.hostedEvent.findFirst({
      where: {
        hostId: event.hostId,
        id: { not: event.id },
        status: 'PUBLISHED',
        listedOnMap: true,
        startsAt: { gt: now },
        ...match,
      },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        slug: true,
        title: true,
        locationName: true,
        category: true,
        startsAt: true,
        endsAt: true,
        coverImage: true,
        priceCents: true,
        capacity: true,
        groupBuckets: true,
        rsvps: {
          where: { OR: [{ status: 'CONFIRMED' }, activeHold] },
          select: { status: true, expiresAt: true, groupLabel: true },
        },
      },
    })

  // Filtering before taking one keeps a later weekly repeat ahead of unrelated dates.
  let next = event.seriesId ? await first({ seriesId: event.seriesId }) : null
  if (!next && event.category) next = await first({ category: event.category })
  if (!next && event.communitySlug) {
    const host = await prisma.host.findUnique({
      where: { id: event.hostId },
      select: { email: true },
    })
    if (await hasApprovedCommunityOwnership(host, event.communitySlug)) {
      next = await first({ communitySlug: event.communitySlug })
    }
  }
  if (!next) return null
  const groups = computeGroupBucketStats(parseEventGroupBuckets(next.groupBuckets), next.rsvps, now)
  const full = computeCapacityStats(next.capacity, next.rsvps.length).isFull
  return {
    id: next.id,
    slug: next.slug,
    title: next.title,
    locationName: next.locationName,
    category: next.category,
    startsAt: next.startsAt.toISOString(),
    endsAt: next.endsAt?.toISOString() ?? null,
    coverImage: sanitizeCoverImageUrl(next.coverImage),
    priceCents: next.priceCents,
    isFull: full || (groups.length > 0 && groups.every((group) => group.isFull)),
  }
}

/** Only call for the signed-in ticket owner. Never use a request-supplied email. */
export async function getRecapNext(event: Source, email: string): Promise<RecapNext | null> {
  const owner = email.trim().toLowerCase()
  if (!owner) return null
  const now = new Date()
  const activeHold = { status: { in: ['PENDING_PAYMENT', 'OFFERED'] }, expiresAt: { gt: now } }
  const next = await getHostRecapNext(event, now)
  if (!next) return null

  const { id, ...details } = next
  // Keep ticket codes out of the capacity query, including when several people share a group.
  const reservations = await prisma.eventRsvp.findMany({
    where: {
      hostedEventId: id,
      email: { equals: owner, mode: 'insensitive' },
      OR: [{ status: 'CONFIRMED' }, { status: 'WAITLISTED' }, activeHold],
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { ticketCode: true, email: true, status: true, expiresAt: true },
  })
  const pass = reservations.find(
    (r) => r.email.trim().toLowerCase() === owner && liveStatus(r, now),
  )
  return {
    ...details,
    passHref: pass
      ? '/e/' + encodeURIComponent(next.slug) + '/ticket/' + encodeURIComponent(pass.ticketCode)
      : null,
    passStatus: pass ? liveStatus(pass, now) : null,
  }
}
