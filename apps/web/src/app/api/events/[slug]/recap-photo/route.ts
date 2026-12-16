import type { NextRequest } from 'next/server'
import { getCurrentHost } from '@/lib/host-auth'
import { prisma } from '@/lib/prisma'
import { canShowRecap, readRecapPhoto, recapPhotoError } from '@/lib/recap-photo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const account = await getCurrentHost(request)
  if (!account)
    return recapPhotoError(401, 'Sign in with your ticket email to see the group photo.')
  const { slug } = await context.params
  const owner = account.email.trim().toLowerCase()
  const event = await prisma.hostedEvent.findUnique({
    where: { slug },
    select: {
      id: true,
      startsAt: true,
      endsAt: true,
      status: true,
      rsvps: {
        where: {
          email: { equals: owner, mode: 'insensitive' },
          status: 'CONFIRMED',
          checkedInAt: { not: null },
        },
        select: { email: true },
      },
    },
  })
  // Match the same exact normalized identity used for the attendee's pass.
  if (
    !event ||
    !canShowRecap(event) ||
    !event.rsvps.some((rsvp) => rsvp.email.trim().toLowerCase() === owner)
  )
    return recapPhotoError(404, 'Group photo not found.')
  return readRecapPhoto(request, event.id)
}
