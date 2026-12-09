import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { isAdminRequestAuthorized } from '@/lib/admin-auth'
import { parseSessionInput } from '@/lib/session-store'

async function unauthorized(request: NextRequest) {
  return !(await isAdminRequestAuthorized(request))
}

export async function GET(request: NextRequest) {
  if (await unauthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const sessions = await prisma.directorySession.findMany({
    where: { status: { in: ['LIVE', 'DRAFT'] } },
    orderBy: [{ status: 'asc' }, { communitySlug: 'asc' }, { weekday: 'asc' }, { startTime: 'asc' }],
  })
  return NextResponse.json({ sessions })
}

// Admin-created sessions go live immediately.
export async function POST(request: NextRequest) {
  if (await unauthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const parsed = parseSessionInput(body ?? {})
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const session = await prisma.directorySession.create({
    data: { ...parsed.data, status: 'LIVE', createdBy: 'admin', confirmedAt: new Date() },
  })
  revalidatePath('/this-week')
  return NextResponse.json({ session })
}

// actions: update | approve | reject | archive | confirm | confirm-all
export async function PATCH(request: NextRequest) {
  if (await unauthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const action = typeof body?.action === 'string' ? body.action : ''
  const id = typeof body?.id === 'string' ? body.id : ''

  if (action === 'confirm-all') {
    const { count } = await prisma.directorySession.updateMany({
      where: { status: 'LIVE', kind: 'RECURRING' },
      data: { confirmedAt: new Date() },
    })
    revalidatePath('/this-week')
    return NextResponse.json({ ok: true, count })
  }

  const existing = id ? await prisma.directorySession.findUnique({ where: { id } }) : null
  if (!existing) return NextResponse.json({ error: 'Session not found.' }, { status: 404 })

  if (action === 'update') {
    const parsed = parseSessionInput({ ...existing, ...(body?.data ?? {}) })
    if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })
    const session = await prisma.directorySession.update({
      where: { id },
      data: { ...parsed.data, confirmedAt: existing.status === 'LIVE' ? new Date() : existing.confirmedAt },
    })
    revalidatePath('/this-week')
    return NextResponse.json({ session })
  }

  if (action === 'approve') {
    if (existing.status !== 'DRAFT') return NextResponse.json({ error: 'Only drafts can be approved.' }, { status: 400 })
    await prisma.$transaction(async (tx) => {
      // A RECURRING or ONE_OFF draft with targetId is an edit: retire the session it replaces.
      if (existing.targetId && existing.kind !== 'CANCELLATION') {
        await tx.directorySession.updateMany({ where: { id: existing.targetId, status: 'LIVE' }, data: { status: 'ARCHIVED' } })
      }
      await tx.directorySession.update({ where: { id }, data: { status: 'LIVE', confirmedAt: new Date() } })
    })
    revalidatePath('/this-week')
    return NextResponse.json({ ok: true })
  }

  const statusFor: Record<string, string> = { reject: 'REJECTED', archive: 'ARCHIVED' }
  if (statusFor[action]) {
    await prisma.directorySession.update({ where: { id }, data: { status: statusFor[action] } })
    revalidatePath('/this-week')
    return NextResponse.json({ ok: true })
  }

  if (action === 'confirm') {
    await prisma.directorySession.update({ where: { id }, data: { confirmedAt: new Date() } })
    revalidatePath('/this-week')
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
}
