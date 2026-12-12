import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getCurrentHost, slugifyHostHandle } from '@/lib/host-auth'
import { sanitizeInstagramHandle, sanitizeStravaUrl } from '@/lib/host-trust-shared'

export const runtime = 'nodejs'

const updateProfileSchema = z.object({
  name: z.string().trim().max(120).optional().or(z.literal('')),
  clubName: z.string().trim().max(120).optional().or(z.literal('')),
  handle: z.string().trim().max(50).optional().or(z.literal('')),
  bio: z.string().trim().max(500).optional().or(z.literal('')),
  instagram: z.string().trim().max(80).optional().or(z.literal('')),
  stravaUrl: z.string().trim().max(250).optional().or(z.literal('')),
  homeArea: z.string().trim().max(80).optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
})

export async function GET(request: NextRequest) {
  const account = await getCurrentHost(request)
  if (!account) {
    return NextResponse.json({ ok: true, authenticated: false, account: null })
  }

  return NextResponse.json({
    ok: true,
    authenticated: true,
    account,
  })
}

export async function PATCH(request: NextRequest) {
  const current = await getCurrentHost(request)
  if (!current) {
    return NextResponse.json({ error: 'Sign-in required.' }, { status: 401 })
  }

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const parsed = updateProfileSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Please check your profile fields.' },
      { status: 400 },
    )
  }

  const input = parsed.data
  let nextHandle: string | null | undefined = undefined

  if (input.handle !== undefined) {
    const cleaned = slugifyHostHandle(input.handle)
    if (input.handle.trim() !== '' && cleaned.length < 2) {
      return NextResponse.json(
        { error: 'Handle must be at least 2 letters or numbers (e.g. marina-run-crew).' },
        { status: 400 },
      )
    }

    if (cleaned) {
      const conflict = await prisma.host.findFirst({
        where: {
          handle: cleaned,
          id: { not: current.id },
        },
        select: { id: true },
      })
      if (conflict) {
        return NextResponse.json(
          { error: `Handle "/h/${cleaned}" is already taken. Try another.` },
          { status: 409 },
        )
      }
      nextHandle = cleaned
    } else {
      nextHandle = null
    }
  }

  const cleanInstagram =
    input.instagram !== undefined ? sanitizeInstagramHandle(input.instagram) : undefined

  let cleanStravaUrl: string | null | undefined = undefined
  if (input.stravaUrl !== undefined) {
    if (input.stravaUrl.trim() === '') {
      cleanStravaUrl = null
    } else {
      const sanitized = sanitizeStravaUrl(input.stravaUrl)
      if (!sanitized) {
        return NextResponse.json(
          {
            error:
              'Please enter a valid Strava club or athlete link (e.g. strava.com/clubs/your-club).',
          },
          { status: 400 },
        )
      }
      cleanStravaUrl = sanitized
    }
  }

  const updated = await prisma.host.update({
    where: { id: current.id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() || null } : {}),
      ...(input.clubName !== undefined ? { clubName: input.clubName.trim() || null } : {}),
      ...(nextHandle !== undefined ? { handle: nextHandle } : {}),
      ...(input.bio !== undefined ? { bio: input.bio.trim() || null } : {}),
      ...(cleanInstagram !== undefined ? { instagram: cleanInstagram } : {}),
      ...(cleanStravaUrl !== undefined ? { stravaUrl: cleanStravaUrl } : {}),
      ...(input.homeArea !== undefined ? { homeArea: input.homeArea.trim() || null } : {}),
      ...(input.phone !== undefined ? { phone: input.phone.trim() || null } : {}),
    },
    select: {
      id: true,
      email: true,
      name: true,
      clubName: true,
      handle: true,
      bio: true,
      instagram: true,
      stravaUrl: true,
      homeArea: true,
      phone: true,
      isVerified: true,
      stripeAccountId: true,
      stripeChargesEnabled: true,
    },
  })

  return NextResponse.json({
    ok: true,
    account: updated,
  })
}
