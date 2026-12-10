import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import {
  HOST_COOKIE_NAME,
  allocateUniqueHostHandle,
  createHostSessionToken,
  getHostCookieOptions,
  sanitizeAccountNextPath,
  verifyHostMagicToken,
} from '@/lib/host-auth'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token')
  const payload = verifyHostMagicToken(token)

  if (!payload) {
    return NextResponse.redirect(new URL('/me?error=expired', request.url))
  }

  const existing = await prisma.host.findUnique({
    where: { email: payload.email },
  })

  const handleSeed =
    existing?.clubName ||
    payload.clubName ||
    existing?.name ||
    payload.name ||
    payload.email.split('@')[0] ||
    'sweatbuddy'

  const assignedHandle = existing?.handle ?? (await allocateUniqueHostHandle(handleSeed))

  const host = existing
    ? await prisma.host.update({
        where: { id: existing.id },
        data: {
          name: existing.name || payload.name || null,
          clubName: existing.clubName || payload.clubName || null,
          handle: assignedHandle,
        },
      })
    : await prisma.host.create({
        data: {
          email: payload.email,
          name: payload.name || null,
          clubName: payload.clubName || null,
          handle: assignedHandle,
        },
      })

  const redirectPath = sanitizeAccountNextPath(payload.next)
  const response = NextResponse.redirect(new URL(redirectPath, request.url))
  response.cookies.set(
    HOST_COOKIE_NAME,
    createHostSessionToken(host.id),
    getHostCookieOptions(),
  )
  return response
}
