import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'

export const runtime = 'nodejs'

const blockSchema = z.object({
  email: z.string().trim().email('Valid email is required.').max(255),
  name: z.string().trim().max(160).optional().or(z.literal('')),
  reason: z.string().trim().max(300).optional().or(z.literal('')),
})

const unblockSchema = z.object({
  email: z.string().trim().email('Valid email is required.').max(255),
})

export async function GET(request: NextRequest) {
  const host = await getCurrentHost(request)
  if (!host) {
    return NextResponse.json({ error: 'Host sign-in required.' }, { status: 401 })
  }

  const blocks = await prisma.hostBlockedAttendee.findMany({
    where: { hostId: host.id },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      email: true,
      name: true,
      reason: true,
      createdAt: true,
    },
  })

  return NextResponse.json({
    ok: true,
    blocks: blocks.map((b) => ({
      ...b,
      createdAt: b.createdAt.toISOString(),
    })),
  })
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

  const parsed = blockSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Please check the attendee email.' },
      { status: 400 },
    )
  }

  const email = parsed.data.email.toLowerCase()
  if (email === host.email.toLowerCase()) {
    return NextResponse.json({ error: 'You cannot block your own email.' }, { status: 400 })
  }

  const record = await prisma.hostBlockedAttendee.upsert({
    where: { hostId_email: { hostId: host.id, email } },
    create: {
      hostId: host.id,
      email,
      name: parsed.data.name?.trim() || null,
      reason: parsed.data.reason?.trim() || null,
    },
    update: {
      ...(parsed.data.name?.trim() ? { name: parsed.data.name.trim() } : {}),
      ...(parsed.data.reason?.trim() ? { reason: parsed.data.reason.trim() } : {}),
    },
    select: {
      id: true,
      email: true,
      name: true,
      reason: true,
      createdAt: true,
    },
  })

  return NextResponse.json({
    ok: true,
    block: {
      ...record,
      createdAt: record.createdAt.toISOString(),
    },
  })
}

export async function DELETE(request: NextRequest) {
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

  const parsed = unblockSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Valid email is required.' }, { status: 400 })
  }

  const email = parsed.data.email.toLowerCase()
  await prisma.hostBlockedAttendee.deleteMany({
    where: { hostId: host.id, email },
  })

  return NextResponse.json({ ok: true, email })
}
