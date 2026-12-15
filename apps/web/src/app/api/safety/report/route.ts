import { NextRequest, NextResponse } from 'next/server'
import { checkApiRateLimit } from '@/lib/rate-limit'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { SAFETY_REPORT_REASONS } from '@/lib/host-trust-shared'

export const runtime = 'nodejs'

const ALLOWED_REASONS = new Set<string>(SAFETY_REPORT_REASONS.map((r) => r.value))

const reportSchema = z.object({
  hostedEventId: z.string().trim().max(80).optional(),
  hostId: z.string().trim().max(80).optional(),
  targetLabel: z.string().trim().min(1, 'Target is required.').max(200),
  reason: z.string().trim().min(1).max(80),
  details: z.string().trim().max(1500).optional().or(z.literal('')),
  reporterEmail: z.string().trim().email().max(255).optional().or(z.literal('')),
})

export async function POST(request: NextRequest) {
  const limited = await checkApiRateLimit(request, 'report')
  if (limited) return limited

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const parsed = reportSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Please check your report details.' },
      { status: 400 },
    )
  }

  const { hostedEventId, hostId, targetLabel, reason, details, reporterEmail } = parsed.data
  if (!hostedEventId && !hostId) {
    return NextResponse.json(
      { error: 'Please specify the session or host you are reporting.' },
      { status: 400 },
    )
  }

  const resolvedReason = ALLOWED_REASONS.has(reason) ? reason : 'other'

  // Validate foreign keys softly so invalid IDs never cause a 500
  let validEventId: string | null = null
  let validHostId: string | null = null

  if (hostedEventId) {
    const ev = await prisma.hostedEvent.findUnique({
      where: { id: hostedEventId },
      select: { id: true, hostId: true },
    })
    if (ev) {
      validEventId = ev.id
      validHostId = ev.hostId
    }
  }

  if (!validHostId && hostId) {
    const host = await prisma.host.findUnique({
      where: { id: hostId },
      select: { id: true },
    })
    if (host) validHostId = host.id
  }

  const created = await prisma.safetyReport.create({
    data: {
      hostedEventId: validEventId,
      hostId: validHostId,
      targetLabel,
      reason: resolvedReason,
      details: details?.trim() || null,
      reporterEmail: reporterEmail?.trim().toLowerCase() || null,
      status: 'OPEN',
    },
    select: { id: true, createdAt: true },
  })

  return NextResponse.json(
    {
      ok: true,
      reportId: created.id,
      createdAt: created.createdAt.toISOString(),
    },
    { status: 201 },
  )
}
