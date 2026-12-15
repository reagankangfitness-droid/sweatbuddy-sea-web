import { NextRequest, NextResponse } from 'next/server'
import { checkApiRateLimit } from '@/lib/rate-limit'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'

export const runtime = 'nodejs'

const pulseSchema = z.object({
  occurrenceKey: z.string().trim().min(3).max(200),
  visitorToken: z.string().trim().min(8).max(80),
  firstName: z.string().trim().min(1, 'Enter your first name.').max(40).optional(),
  goingSolo: z.boolean().optional().default(false),
  action: z.enum(['join', 'leave']).optional().default('join'),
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

  const parsed = pulseSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid pulse details.' },
      { status: 400 },
    )
  }

  const { occurrenceKey, visitorToken, firstName, goingSolo, action } = parsed.data

  if (action === 'leave') {
    await prisma.sessionPulse.deleteMany({
      where: { occurrenceKey, visitorToken },
    })
  } else {
    const cleanName = firstName?.trim()
    if (!cleanName) {
      return NextResponse.json({ error: 'Enter your first name to check in.' }, { status: 400 })
    }

    await prisma.sessionPulse.upsert({
      where: {
        occurrenceKey_visitorToken: { occurrenceKey, visitorToken },
      },
      create: {
        occurrenceKey,
        visitorToken,
        firstName: cleanName,
        goingSolo,
      },
      update: {
        firstName: cleanName,
        goingSolo,
      },
    })
  }

  const [pulseCount, soloCount, recent, mine] = await Promise.all([
    prisma.sessionPulse.count({ where: { occurrenceKey } }),
    prisma.sessionPulse.count({ where: { occurrenceKey, goingSolo: true } }),
    prisma.sessionPulse.findMany({
      where: { occurrenceKey },
      orderBy: { createdAt: 'desc' },
      take: 4,
      select: { firstName: true },
    }),
    prisma.sessionPulse.findUnique({
      where: { occurrenceKey_visitorToken: { occurrenceKey, visitorToken } },
      select: { goingSolo: true },
    }),
  ])

  return NextResponse.json({
    ok: true,
    occurrenceKey,
    pulseCount,
    soloCount,
    recentNames: recent.map((r) => r.firstName),
    source: 'community_report',
    verified: false,
    isGoing: Boolean(mine),
    goingSolo: Boolean(mine?.goingSolo),
  })
}
