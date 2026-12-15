import { NextRequest, NextResponse } from 'next/server'
import { customAlphabet } from 'nanoid'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { normalizeCategorySlug } from '@/lib/directory-constants'
import { getCurrentHost } from '@/lib/host-auth'
import { hasApprovedCommunityOwnership } from '@/lib/community-ownership'
import {
  DEFAULT_WAIVER_TEXT,
  computeCapacityStats,
  generateEventSlug,
  parseEventGroupBuckets,
  sanitizeCoverImageUrl,
} from '@/lib/hosted-events'
import { getDefaultCoverForCategory } from '@/lib/sg-spots'

export const runtime = 'nodejs'

const seriesNano = customAlphabet('abcdefghjkmnpqrstuvwxyz23456789', 8)

const createEventSchema = z.object({
  title: z.string().trim().min(3, 'Event title must be at least 3 characters.').max(120),
  description: z.string().trim().max(2000).optional().or(z.literal('')),
  category: z.string().trim().min(1).max(60).optional(),
  communitySlug: z.string().trim().max(120).optional().or(z.literal('')),
  date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please pick a valid date (YYYY-MM-DD).'),
  startTime: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/, 'Please pick a valid start time.'),
  endTime: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/, 'Please pick a valid end time.')
    .optional()
    .or(z.literal('')),
  locationName: z.string().trim().min(2, 'Please add a meeting spot or venue name.').max(160),
  locationUrl: z
    .string()
    .trim()
    .url('Location link must be a valid URL starting with https://')
    .refine((val) => /^https?:\/\//i.test(val), 'Location link must use http or https.')
    .optional()
    .or(z.literal('')),
  routeUrl: z
    .string()
    .trim()
    .url('Route link must be a valid URL starting with https://')
    .refine((val) => /^https?:\/\//i.test(val), 'Route link must use http or https.')
    .optional()
    .or(z.literal('')),
  latitude: z.number().min(1.1).max(1.5).nullable().optional(),
  longitude: z.number().min(103.5).max(104.2).nullable().optional(),
  coverImage: z.string().trim().max(500).optional().or(z.literal('')),
  listedOnMap: z.boolean().optional(),
  sweatTags: z.array(z.string().trim().min(1).max(40)).max(8).optional(),
  paceOrLevel: z.string().trim().max(80).optional().or(z.literal('')),
  wetWeatherPlan: z.string().trim().max(80).optional().or(z.literal('')),
  soloFriendly: z.boolean().optional(),
  requireEmergencyContact: z.boolean().optional(),
  cancelCutoffHours: z
    .union([z.number().int().min(1).max(168), z.null(), z.literal('')])
    .optional(),
  groupBuckets: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(48),
        capacity: z.union([z.number().int().min(1).max(5000), z.null()]).optional(),
      }),
    )
    .max(6)
    .optional(),
  repeatWeeks: z.number().int().min(1).max(4).optional(),
  capacity: z.union([z.number().int().min(1).max(5000), z.null(), z.literal('')]).optional(),
  priceDollars: z.number().min(0, 'Price cannot be negative.').max(2000).optional(),
  waiverText: z.string().trim().max(4000).optional().or(z.literal('')),
})

async function allocateUniqueSlug(title: string): Promise<string> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const candidate = generateEventSlug(title)
    const exists = await prisma.hostedEvent.findUnique({
      where: { slug: candidate },
      select: { id: true },
    })
    if (!exists) return candidate
  }
  return `${generateEventSlug(title)}-${seriesNano().slice(0, 3)}`
}

export async function GET(request: NextRequest) {
  const host = await getCurrentHost(request)
  if (!host) {
    return NextResponse.json({ error: 'Host sign-in required.' }, { status: 401 })
  }

  const now = new Date()
  const events = await prisma.hostedEvent.findMany({
    where: { hostId: host.id },
    orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }],
    include: {
      rsvps: {
        select: {
          status: true,
          expiresAt: true,
          checkedInAt: true,
          amountCents: true,
        },
      },
    },
  })

  const data = events.map((event) => {
    const confirmedCount = event.rsvps.filter((r) => r.status === 'CONFIRMED').length
    const checkedInCount = event.rsvps.filter(
      (r) => r.status === 'CONFIRMED' && r.checkedInAt !== null,
    ).length
    const pendingCount = event.rsvps.filter(
      (r) => r.status === 'PENDING_PAYMENT' && r.expiresAt && r.expiresAt > now,
    ).length
    const offeredCount = event.rsvps.filter(
      (r) => r.status === 'OFFERED' && r.expiresAt && r.expiresAt > now,
    ).length
    const waitlistCount = event.rsvps.filter((r) => r.status === 'WAITLISTED').length
    const collectedCents = event.rsvps
      .filter((r) => r.status === 'CONFIRMED')
      .reduce((sum, r) => sum + r.amountCents, 0)
    const { spotsLeft, isFull } = computeCapacityStats(
      event.capacity,
      confirmedCount + pendingCount + offeredCount,
    )

    return {
      id: event.id,
      slug: event.slug,
      title: event.title,
      category: event.category,
      startsAt: event.startsAt.toISOString(),
      endsAt: event.endsAt ? event.endsAt.toISOString() : null,
      locationName: event.locationName,
      coverImage: event.coverImage,
      listedOnMap: event.listedOnMap,
      capacity: event.capacity,
      priceCents: event.priceCents,
      currency: event.currency,
      status: event.status,
      confirmedCount,
      checkedInCount,
      pendingCount,
      offeredCount,
      waitlistCount,
      collectedCents,
      spotsLeft,
      isFull,
    }
  })

  return NextResponse.json({ ok: true, host, events: data })
}

export async function POST(request: NextRequest) {
  const host = await getCurrentHost(request)
  if (!host) {
    return NextResponse.json({ error: 'Host sign-in required.' }, { status: 401 })
  }

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const parsed = createEventSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Please check the event fields.' },
      { status: 400 },
    )
  }

  const input = parsed.data
  const startsAt = new Date(`${input.date}T${input.startTime}:00+08:00`)
  if (Number.isNaN(startsAt.getTime())) {
    return NextResponse.json({ error: 'Invalid start date or time.' }, { status: 400 })
  }

  let endsAt: Date | null = null
  if (input.endTime) {
    endsAt = new Date(`${input.date}T${input.endTime}:00+08:00`)
    if (Number.isNaN(endsAt.getTime())) {
      return NextResponse.json({ error: 'Invalid end time.' }, { status: 400 })
    }
    if (endsAt <= startsAt) {
      return NextResponse.json({ error: 'End time must be after start time.' }, { status: 400 })
    }
  }

  const priceDollars = input.priceDollars ?? 0
  if (priceDollars > 0 && priceDollars < 0.5) {
    return NextResponse.json(
      { error: 'Paid events must be at least S$0.50 (Stripe minimum), or set to S$0 for Free.' },
      { status: 400 },
    )
  }
  const priceCents = Math.round(priceDollars * 100)

  const normalizedBuckets = parseEventGroupBuckets(input.groupBuckets ?? [])
  const hasGroupBuckets = normalizedBuckets.length > 0
  const allGroupsCapped = hasGroupBuckets && normalizedBuckets.every((b) => b.capacity !== null)
  const totalBucketCap = allGroupsCapped
    ? normalizedBuckets.reduce((sum, b) => sum + (b.capacity ?? 0), 0)
    : null

  const capacity = hasGroupBuckets
    ? totalBucketCap
    : typeof input.capacity === 'number' && Number.isFinite(input.capacity)
      ? input.capacity
      : null

  const cancelCutoffHours =
    typeof input.cancelCutoffHours === 'number' && Number.isFinite(input.cancelCutoffHours)
      ? input.cancelCutoffHours
      : null

  let communitySlug: string | null = null
  if (input.communitySlug) {
    if (!(await hasApprovedCommunityOwnership(host, input.communitySlug))) {
      return NextResponse.json(
        {
          error:
            'An approved ownership claim is required to publish for this club. You can publish a standalone session instead.',
        },
        { status: 403 },
      )
    }
    const community = await prisma.community.findUnique({
      where: { slug: input.communitySlug },
      select: { slug: true },
    })
    if (community) {
      communitySlug = community.slug
    }
  }

  const normalizedCategory = normalizeCategorySlug(input.category)
  const safeCover =
    sanitizeCoverImageUrl(input.coverImage) ?? getDefaultCoverForCategory(normalizedCategory)
  const sweatTags = Array.from(
    new Set((input.sweatTags ?? []).map((t) => t.trim()).filter(Boolean)),
  )
  const repeatWeeks = input.repeatWeeks ?? 1
  const seriesId = repeatWeeks > 1 ? `ser_${seriesNano()}` : null

  const createdEvents = []
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000

  for (let weekIdx = 0; weekIdx < repeatWeeks; weekIdx++) {
    const slug = await allocateUniqueSlug(input.title)
    const weekStart = new Date(startsAt.getTime() + weekIdx * WEEK_MS)
    const weekEnd = endsAt ? new Date(endsAt.getTime() + weekIdx * WEEK_MS) : null

    const created = await prisma.hostedEvent.create({
      data: {
        hostId: host.id,
        slug,
        title: input.title,
        description: input.description || null,
        category: normalizedCategory,
        communitySlug,
        startsAt: weekStart,
        endsAt: weekEnd,
        locationName: input.locationName,
        locationUrl: input.locationUrl || null,
        routeUrl: input.routeUrl || null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        coverImage: safeCover,
        listedOnMap: input.listedOnMap ?? true,
        sweatTags,
        paceOrLevel: input.paceOrLevel || null,
        wetWeatherPlan: input.wetWeatherPlan || null,
        soloFriendly: input.soloFriendly ?? true,
        requireEmergencyContact: input.requireEmergencyContact ?? false,
        cancelCutoffHours,
        groupBuckets: hasGroupBuckets
          ? (normalizedBuckets as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        seriesId,
        capacity,
        priceCents,
        currency: 'sgd',
        waiverText: input.waiverText || DEFAULT_WAIVER_TEXT,
        status: 'PUBLISHED',
      },
    })
    createdEvents.push(created)
  }

  const first = createdEvents[0]

  return NextResponse.json(
    {
      ok: true,
      event: {
        id: first.id,
        slug: first.slug,
        title: first.title,
        startsAt: first.startsAt.toISOString(),
        endsAt: first.endsAt ? first.endsAt.toISOString() : null,
      },
      createdCount: createdEvents.length,
      seriesId,
      publicUrl: `/e/${first.slug}`,
      rosterUrl: `/host/events/${first.id}`,
    },
    { status: 201 },
  )
}
