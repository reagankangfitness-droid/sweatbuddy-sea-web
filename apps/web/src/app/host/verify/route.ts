import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import {
  HOST_COOKIE_NAME,
  createHostSessionToken,
  getHostCookieOptions,
  verifyHostMagicToken,
} from '@/lib/host-auth'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token')
  const payload = verifyHostMagicToken(token)

  if (!payload) {
    return NextResponse.redirect(new URL('/host?error=expired', request.url))
  }

  const existing = await prisma.host.findUnique({
    where: { email: payload.email },
  })

  const host = existing
    ? await prisma.host.update({
        where: { id: existing.id },
        data: {
          name: existing.name || payload.name || null,
          clubName: existing.clubName || payload.clubName || null,
        },
      })
    : await prisma.host.create({
        data: {
          email: payload.email,
          name: payload.name || null,
          clubName: payload.clubName || null,
        },
      })

  const redirectPath =
    payload.next && payload.next.startsWith('/host') ? payload.next : '/host/new'
  const response = NextResponse.redirect(new URL(redirectPath, request.url))
  response.cookies.set(
    HOST_COOKIE_NAME,
    createHostSessionToken(host.id),
    getHostCookieOptions(),
  )
  return response
}
