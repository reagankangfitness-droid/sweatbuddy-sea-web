import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'

export const runtime = 'nodejs'

const hostBeaconSchema = z.object({
  status: z.enum(['ON_DRY', 'SHELTERED', 'DELAYED']),
  note: z.string().trim().max(140).optional(),
})

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const host = await getCurrentHost(request)
  if (!host) {
    return NextResponse.json({ error: 'Host sign-in required.' }, { status: 401 })
  }

  const { id } = await context.params
  const event = await prisma.hostedEvent.findUnique({
    where: { id },
    select: { id: true, hostId: true },
  })
  if (!event || event.hostId !== host.id) {
    return NextResponse.json({ error: 'Event not found.' }, { status: 404 })
  }

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const parsed = hostBeaconSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid status update.' },
      { status: 400 },
    )
  }

  const hostLabel = host.clubName || host.name || 'Host'
  const reportedBy = `Host · ${hostLabel}`.slice(0, 60)
  const occurrenceKey = `hosted-${event.id}`

  const created = await prisma.sessionStatusBeacon.create({
    data: {
      occurrenceKey,
      status: parsed.data.status,
      note: parsed.data.note?.trim() || null,
      reportedBy,
      visitorToken: `host-${host.id}`,
    },
  })

  return NextResponse.json({
    ok: true,
    beacon: {
      status: created.status,
      note: created.note,
      reportedBy: created.reportedBy,
      createdAt: created.createdAt.toISOString(),
    },
  })
}
