import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { hasApprovedCommunityOwnership } from '@/lib/community-ownership'
import { generateEventSlug } from '@/lib/hosted-events'

export const runtime = 'nodejs'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const host = await getCurrentHost(request)
  if (!host) {
    return NextResponse.json({ error: 'Host sign-in required.' }, { status: 401 })
  }

  const { id } = await context.params
  const source = await prisma.hostedEvent.findUnique({ where: { id } })
  if (!source || source.hostId !== host.id) {
    return NextResponse.json({ error: 'Event not found.' }, { status: 404 })
  }

  // Shift forward by +7 days (if source is in the past, keep stepping +7d until it's in the future)
  const nowMs = Date.now()
  let nextStartMs = source.startsAt.getTime() + WEEK_MS
  while (nextStartMs < nowMs) {
    nextStartMs += WEEK_MS
  }
  const shiftMs = nextStartMs - source.startsAt.getTime()
  const nextStartsAt = new Date(nextStartMs)
  const nextEndsAt = source.endsAt ? new Date(source.endsAt.getTime() + shiftMs) : null

  let slug = generateEventSlug(source.title)
  const conflict = await prisma.hostedEvent.findUnique({
    where: { slug },
    select: { id: true },
  })
  if (conflict) {
    slug = generateEventSlug(source.title)
  }

  const communitySlug =
    source.communitySlug && (await hasApprovedCommunityOwnership(host, source.communitySlug))
      ? source.communitySlug
      : null
  const cloned = await prisma.hostedEvent.create({
    data: {
      hostId: host.id,
      slug,
      title: source.title,
      description: source.description,
      category: source.category,
      communitySlug,
      startsAt: nextStartsAt,
      endsAt: nextEndsAt,
      locationName: source.locationName,
      locationUrl: source.locationUrl,
      routeUrl: source.routeUrl,
      latitude: source.latitude,
      longitude: source.longitude,
      coverImage: source.coverImage,
      listedOnMap: source.listedOnMap,
      sweatTags: source.sweatTags,
      paceOrLevel: source.paceOrLevel,
      wetWeatherPlan: source.wetWeatherPlan,
      soloFriendly: source.soloFriendly,
      requireEmergencyContact: source.requireEmergencyContact,
      cancelCutoffHours: source.cancelCutoffHours,
      groupBuckets:
        source.groupBuckets === null
          ? Prisma.JsonNull
          : (source.groupBuckets as Prisma.InputJsonValue),
      seriesId: source.seriesId,
      capacity: source.capacity,
      priceCents: source.priceCents,
      currency: source.currency,
      waiverText: source.waiverText,
      status: 'PUBLISHED',
    },
  })

  return NextResponse.json(
    {
      ok: true,
      event: {
        id: cloned.id,
        slug: cloned.slug,
        title: cloned.title,
        startsAt: cloned.startsAt.toISOString(),
      },
      publicUrl: `/e/${cloned.slug}`,
      rosterUrl: `/host/events/${cloned.id}`,
    },
    { status: 201 },
  )
}
