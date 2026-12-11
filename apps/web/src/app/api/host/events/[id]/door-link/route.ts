import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { generateDoorToken } from '@/lib/host-ops'

export const runtime = 'nodejs'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const host = await getCurrentHost(request)
  if (!host) {
    return NextResponse.json({ error: 'Host sign-in required.' }, { status: 401 })
  }

  const { id } = await context.params
  const body = (await request.json().catch(() => null)) as { rotate?: boolean } | null
  const rotate = Boolean(body?.rotate)

  const event = await prisma.hostedEvent.findUnique({
    where: { id },
    select: { id: true, hostId: true, doorToken: true },
  })
  if (!event || event.hostId !== host.id) {
    return NextResponse.json({ error: 'Event not found.' }, { status: 404 })
  }

  const nextToken = !rotate && event.doorToken ? event.doorToken : generateDoorToken()
  if (nextToken !== event.doorToken) {
    await prisma.hostedEvent.update({
      where: { id: event.id },
      data: { doorToken: nextToken },
    })
  }

  return NextResponse.json({
    ok: true,
    doorToken: nextToken,
    doorPath: `/door/${nextToken}`,
  })
}

export async function DELETE(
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

  await prisma.hostedEvent.update({
    where: { id: event.id },
    data: { doorToken: null },
  })

  return NextResponse.json({ ok: true, revoked: true })
}
