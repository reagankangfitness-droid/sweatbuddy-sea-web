import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { prisma } from '@/lib/prisma'

export const runtime = 'nodejs'

const patchSafetySchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('report'),
    id: z.string().trim().min(1),
    status: z.enum(['OPEN', 'RESOLVED', 'DISMISSED']),
    adminNotes: z.string().trim().max(1000).optional(),
  }),
  z.object({
    kind: z.literal('verify_host'),
    hostId: z.string().trim().min(1),
    isVerified: z.boolean(),
  }),
])

export async function GET() {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const [reports, hosts] = await Promise.all([
    prisma.safetyReport.findMany({
      where: { status: 'OPEN' },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        hostedEvent: { select: { slug: true, title: true } },
        host: { select: { name: true, clubName: true, handle: true, email: true } },
      },
    }),
    prisma.host.findMany({
      orderBy: { createdAt: 'desc' },
      take: 120,
      select: {
        id: true,
        email: true,
        name: true,
        clubName: true,
        handle: true,
        instagram: true,
        stravaUrl: true,
        isVerified: true,
        verifiedAt: true,
        stripeChargesEnabled: true,
        createdAt: true,
        events: {
          where: { status: 'PUBLISHED' },
          select: {
            id: true,
            rsvps: {
              where: { status: 'CONFIRMED', checkedInAt: { not: null } },
              select: { id: true },
            },
          },
        },
        feedbacks: {
          select: { wouldJoinAgain: true },
        },
        safetyReports: {
          where: { status: 'OPEN' },
          select: { id: true },
        },
      },
    }),
  ])

  return NextResponse.json({
    ok: true,
    reports: reports.map((r) => ({
      id: r.id,
      targetLabel: r.targetLabel,
      reason: r.reason,
      details: r.details ?? '',
      reporterEmail: r.reporterEmail ?? '',
      status: r.status,
      eventSlug: r.hostedEvent?.slug ?? null,
      hostHandle: r.host?.handle ?? null,
      hostName: r.host?.clubName || r.host?.name || r.host?.email || null,
      createdAt: r.createdAt.toISOString(),
    })),
    hosts: hosts.map((h) => {
      const totalCheckedIn = h.events.reduce((sum, ev) => sum + ev.rsvps.length, 0)
      const feedbackCount = h.feedbacks.length
      const positiveCount = h.feedbacks.filter((f) => f.wouldJoinAgain).length
      return {
        id: h.id,
        email: h.email,
        displayName: h.clubName || h.name || h.email.split('@')[0],
        handle: h.handle,
        instagram: h.instagram,
        stravaUrl: h.stravaUrl,
        isVerified: h.isVerified,
        stripeChargesEnabled: h.stripeChargesEnabled,
        sessionsHosted: h.events.length,
        totalCheckedIn,
        feedbackCount,
        wouldJoinAgainPct:
          feedbackCount > 0 ? Math.round((positiveCount / feedbackCount) * 100) : null,
        openReports: h.safetyReports.length,
        createdAt: h.createdAt.toISOString(),
      }
    }),
  })
}

export async function PATCH(request: NextRequest) {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const parsed = patchSafetySchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid update payload.' },
      { status: 400 },
    )
  }

  if (parsed.data.kind === 'report') {
    const updated = await prisma.safetyReport.update({
      where: { id: parsed.data.id },
      data: {
        status: parsed.data.status,
        ...(parsed.data.adminNotes !== undefined ? { adminNotes: parsed.data.adminNotes } : {}),
      },
      select: { id: true, status: true },
    })
    return NextResponse.json({ ok: true, report: updated })
  }

  const updatedHost = await prisma.host.update({
    where: { id: parsed.data.hostId },
    data: {
      isVerified: parsed.data.isVerified,
      verifiedAt: parsed.data.isVerified ? new Date() : null,
    },
    select: { id: true, isVerified: true, verifiedAt: true },
  })

  return NextResponse.json({
    ok: true,
    host: {
      ...updatedHost,
      verifiedAt: updatedHost.verifiedAt ? updatedHost.verifiedAt.toISOString() : null,
    },
  })
}
