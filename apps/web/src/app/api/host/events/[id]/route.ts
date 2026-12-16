import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { normalizeCategorySlug } from '@/lib/directory-constants'
import { getCurrentHost } from '@/lib/host-auth'
import { hasApprovedCommunityOwnership } from '@/lib/community-ownership'
import {
  DEFAULT_WAIVER_TEXT,
  getAppBaseUrl,
  parseEventGroupBuckets,
  sanitizeCoverImageUrl,
} from '@/lib/hosted-events'
import { processEventCancellation } from '@/lib/hosted-event-operations'

export const runtime = 'nodejs'

const updateEventSchema = z.object({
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
  capacity: z.union([z.number().int().min(1).max(5000), z.null(), z.literal('')]).optional(),
  priceDollars: z.number().min(0, 'Price cannot be negative.').max(2000).optional(),
  waiverText: z.string().trim().max(4000).optional().or(z.literal('')),
  status: z.enum(['PUBLISHED', 'CANCELLED']).optional(),
})

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const host = await getCurrentHost(request)
  if (!host) {
    return NextResponse.json({ error: 'Host sign-in required.' }, { status: 401 })
  }

  const { id } = await context.params
  const event = await prisma.hostedEvent.findUnique({ where: { id } })
  if (!event || event.hostId !== host.id) {
    return NextResponse.json({ error: 'Event not found.' }, { status: 404 })
  }

  return NextResponse.json({ ok: true, event })
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const host = await getCurrentHost(request)
  if (!host) {
    return NextResponse.json({ error: 'Host sign-in required.' }, { status: 401 })
  }

  const { id } = await context.params
  const existing = await prisma.hostedEvent.findUnique({ where: { id } })
  if (!existing || existing.hostId !== host.id) {
    return NextResponse.json({ error: 'Event not found.' }, { status: 404 })
  }

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const parsed = updateEventSchema.safeParse(rawBody)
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
    if (Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      return NextResponse.json({ error: 'End time must be after start time.' }, { status: 400 })
    }
  }

  const priceDollars = input.priceDollars ?? existing.priceCents / 100
  if (priceDollars > 0 && priceDollars < 0.5) {
    return NextResponse.json(
      { error: 'Paid events must be at least S$0.50 (Stripe minimum), or set to S$0 for Free.' },
      { status: 400 },
    )
  }
  const priceCents = Math.round(priceDollars * 100)

  const bucketsProvided = input.groupBuckets !== undefined
  const normalizedBuckets = bucketsProvided
    ? parseEventGroupBuckets(input.groupBuckets)
    : parseEventGroupBuckets(existing.groupBuckets)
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
    input.cancelCutoffHours === undefined
      ? existing.cancelCutoffHours
      : typeof input.cancelCutoffHours === 'number' && Number.isFinite(input.cancelCutoffHours)
        ? input.cancelCutoffHours
        : null

  let communitySlug: string | null = null
  if (input.communitySlug) {
    if (!(await hasApprovedCommunityOwnership(host, input.communitySlug))) {
      return NextResponse.json(
        {
          error:
            'An approved ownership claim is required to link this club. Save the session as standalone instead.',
        },
        { status: 403 },
      )
    }
    const community = await prisma.community.findUnique({
      where: { slug: input.communitySlug },
      select: { slug: true },
    })
    communitySlug = community?.slug ?? null
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM hosted_events WHERE id = ${existing.id} FOR UPDATE`
    const current = await tx.hostedEvent.findUnique({ where: { id: existing.id } })
    if (!current || current.hostId !== host.id) return null

    const event = await tx.hostedEvent.update({
      where: { id: existing.id },
      data: {
        title: input.title,
        description: input.description || null,
        category: normalizeCategorySlug(input.category ?? existing.category),
        communitySlug,
        startsAt,
        endsAt,
        locationName: input.locationName,
        locationUrl: input.locationUrl || null,
        routeUrl: input.routeUrl !== undefined ? input.routeUrl || null : existing.routeUrl,
        latitude: input.latitude !== undefined ? input.latitude : existing.latitude,
        longitude: input.longitude !== undefined ? input.longitude : existing.longitude,
        coverImage:
          input.coverImage !== undefined
            ? sanitizeCoverImageUrl(input.coverImage)
            : existing.coverImage,
        listedOnMap: input.listedOnMap ?? existing.listedOnMap,
        sweatTags:
          input.sweatTags !== undefined
            ? Array.from(new Set(input.sweatTags.map((t) => t.trim()).filter(Boolean)))
            : existing.sweatTags,
        paceOrLevel:
          input.paceOrLevel !== undefined ? input.paceOrLevel || null : existing.paceOrLevel,
        wetWeatherPlan:
          input.wetWeatherPlan !== undefined
            ? input.wetWeatherPlan || null
            : existing.wetWeatherPlan,
        soloFriendly: input.soloFriendly ?? existing.soloFriendly,
        requireEmergencyContact: input.requireEmergencyContact ?? existing.requireEmergencyContact,
        cancelCutoffHours,
        ...(bucketsProvided
          ? {
              groupBuckets: hasGroupBuckets
                ? (normalizedBuckets as unknown as Prisma.InputJsonValue)
                : Prisma.JsonNull,
            }
          : {}),
        capacity,
        priceCents,
        waiverText: input.waiverText || DEFAULT_WAIVER_TEXT,
        status: input.status ?? current.status,
      },
    })

    if (event.status === 'CANCELLED') {
      const now = new Date()
      // Persist refund authorization for actual payments before changing status.
      // A late payment webhook authorizes its own refund when it arrives.
      await tx.eventRsvp.updateMany({
        where: {
          hostedEventId: event.id,
          status: { in: ['CONFIRMED', 'PENDING_PAYMENT'] },
          amountCents: { gt: 0 },
          stripePaymentIntentId: { not: null },
          refundRequestedAt: null,
        },
        data: { refundRequestedAt: now },
      })
      await tx.eventRsvp.updateMany({
        where: {
          hostedEventId: event.id,
          status: { in: ['CONFIRMED', 'PENDING_PAYMENT', 'WAITLISTED', 'OFFERED'] },
        },
        data: {
          status: 'CANCELLED',
          cancelledAt: now,
          expiresAt: null,
          cancellationReason: 'EVENT_CANCELLED',
        },
      })
    }
    return event
  })

  if (!updated) {
    return NextResponse.json({ error: 'Event not found.' }, { status: 404 })
  }
  let cancellationProcessing
  if (updated.status === 'CANCELLED') {
    // Checkout expiry, refunds and notices run after committing the cancellation;
    // the durable state lets the scheduled worker resume interrupted work.
    try {
      cancellationProcessing = await processEventCancellation(
        updated.id,
        getAppBaseUrl(request.url),
      )
    } catch (error) {
      console.error('[host/events] Cancellation follow-up is pending:', error)
      return NextResponse.json(
        {
          error: 'The session is cancelled. Refunds and attendee notices are being retried.',
          cancellationPending: true,
        },
        { status: 503 },
      )
    }
  }

  return NextResponse.json({
    ok: true,
    ...(cancellationProcessing
      ? {
          cancellationProcessing,
          cancellationPending:
            cancellationProcessing.notificationsPending > 0 ||
            cancellationProcessing.refundsPending > 0 ||
            cancellationProcessing.checkoutsPending > 0,
        }
      : {}),
    event: {
      id: updated.id,
      slug: updated.slug,
      title: updated.title,
    },
    publicUrl: `/e/${updated.slug}`,
    rosterUrl: `/host/events/${updated.id}`,
  })
}
