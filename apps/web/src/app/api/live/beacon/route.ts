import { NextRequest, NextResponse } from 'next/server'
import { checkApiRateLimit } from '@/lib/rate-limit'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'

export const runtime = 'nodejs'

const beaconSchema = z.object({
  occurrenceKey: z.string().trim().min(3).max(200),
  visitorToken: z.string().trim().min(8).max(80),
  reportedBy: z.string().trim().min(1, 'Add your first name.').max(40),
  status: z.enum(['ON_DRY', 'SHELTERED', 'DELAYED']),
  note: z.string().trim().max(140).optional().or(z.literal('')),
})

export async function POST(request: NextRequest) {
  const limited = await checkApiRateLimit(request, 'api')
  if (limited) return limited

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const parsed = beaconSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid status update.' },
      { status: 400 },
    )
  }

  const { occurrenceKey, visitorToken, reportedBy, status, note } = parsed.data
  const twoMinsAgo = new Date(Date.now() - 2 * 60 * 1000)

  const recentMine = await prisma.sessionStatusBeacon.findFirst({
    where: {
      occurrenceKey,
      visitorToken,
      createdAt: { gt: twoMinsAgo },
    },
    orderBy: { createdAt: 'desc' },
  })

  const saved = recentMine
    ? await prisma.sessionStatusBeacon.update({
        where: { id: recentMine.id },
        data: {
          status,
          note: note || null,
          reportedBy,
          createdAt: new Date(),
        },
      })
    : await prisma.sessionStatusBeacon.create({
        data: {
          occurrenceKey,
          visitorToken,
          reportedBy,
          status,
          note: note || null,
        },
      })

  return NextResponse.json(
    {
      ok: true,
      occurrenceKey,
      source: 'community_report',
      verified: false,
      beacon: {
        status: saved.status as 'ON_DRY' | 'SHELTERED' | 'DELAYED',
        note: saved.note,
        reportedBy: saved.reportedBy,
        createdAt: saved.createdAt.toISOString(),
      },
    },
    { status: 201 },
  )
}
