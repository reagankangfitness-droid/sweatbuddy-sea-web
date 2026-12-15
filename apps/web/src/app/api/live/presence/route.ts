import { NextRequest, NextResponse } from 'next/server'
import { checkApiRateLimit } from '@/lib/rate-limit'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { getAreaActivityPulse } from '@/lib/site-presence'

export const runtime = 'nodejs'

const heartbeatSchema = z.object({
  visitorToken: z
    .string()
    .trim()
    .min(8)
    .max(80)
    .regex(/^[a-zA-Z0-9_-]+$/),
  area: z.string().trim().max(60).optional(),
})

export async function GET() {
  const pulse = await getAreaActivityPulse()
  return NextResponse.json({ ok: true, pulse })
}

export async function POST(request: NextRequest) {
  const limited = await checkApiRateLimit(request, 'api')
  if (limited) return limited

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const parsed = heartbeatSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid visitor token.' }, { status: 400 })
  }

  const host = await getCurrentHost(request).catch(() => null)
  const isSignedUp = Boolean(host)
  const area = parsed.data.area?.trim().slice(0, 60) || 'local'

  try {
    await prisma.sitePresence.upsert({
      where: { visitorToken: parsed.data.visitorToken },
      create: {
        visitorToken: parsed.data.visitorToken,
        area,
        isSignedUp,
        lastSeenAt: new Date(),
      },
      update: {
        lastSeenAt: new Date(),
        ...(isSignedUp ? { isSignedUp: true } : {}),
        ...(parsed.data.area ? { area } : {}),
      },
    })
  } catch {
    // Non-blocking heartbeat: still return current counts
  }

  const pulse = await getAreaActivityPulse()
  return NextResponse.json({ ok: true, pulse })
}
