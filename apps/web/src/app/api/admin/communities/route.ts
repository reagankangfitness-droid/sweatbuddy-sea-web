import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { isAdminRequestAuthorized } from '@/lib/admin-auth'
import { getAllAdminCommunities } from '@/lib/directory'
import { normalizeCategorySlug } from '@/lib/directory-constants'

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
}

function cleanString(value: unknown, max = 500): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, max) : null
}

function cleanStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'string' ? item.trim().toLowerCase() : ''))
      .filter(Boolean)
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)
  }
  return []
}

function cleanNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.trim())
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

export async function GET(request: NextRequest) {
  if (!(await isAdminRequestAuthorized(request))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const communities = await getAllAdminCommunities()
  return NextResponse.json({ communities })
}

export async function POST(request: NextRequest) {
  if (!(await isAdminRequestAuthorized(request))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 })
    }

    const name = cleanString(body.name, 160)
    if (!name) {
      return NextResponse.json({ error: 'Community name is required.' }, { status: 400 })
    }

    const slug = slugify(cleanString(body.slug, 140) || name)
    if (!slug) {
      return NextResponse.json({ error: 'A valid slug is required.' }, { status: 400 })
    }

    const singapore = await prisma.city.findUnique({ where: { slug: 'singapore' }, select: { id: true } })

    const data = {
      name,
      slug,
      description: cleanString(body.description, 4000),
      category: normalizeCategorySlug(cleanString(body.category, 60)),
      cityId: singapore?.id ?? null,
      region: cleanString(body.region, 80) || 'central',
      usualArea: cleanString(body.usualArea, 160) || 'Singapore',
      meetingPoint: cleanString(body.meetingPoint, 240),
      latitude: cleanNumber(body.latitude),
      longitude: cleanNumber(body.longitude),
      usualSchedule: cleanString(body.usualSchedule, 220),
      scheduleDays: cleanStringArray(body.scheduleDays),
      scheduleTimeOfDay: cleanStringArray(body.scheduleTimeOfDay),
      paceOrLevel: cleanString(body.paceOrLevel, 180),
      priceType: cleanString(body.priceType, 40) || 'free',
      priceDetails: cleanString(body.priceDetails, 240),
      beginnerFriendly: Boolean(body.beginnerFriendly),
      soloFriendly: body.soloFriendly === undefined ? true : Boolean(body.soloFriendly),
      bestFor: cleanString(body.bestFor, 1000),
      whatToExpect: cleanString(body.whatToExpect, 1500),
      vibeTags: cleanStringArray(body.vibeTags),
      joinPlatform: cleanString(body.joinPlatform, 40) || 'website',
      communityLink: cleanString(body.communityLink, 500) || cleanString(body.primaryJoinUrl, 500),
      websiteUrl: cleanString(body.websiteUrl, 500),
      instagramHandle: cleanString(body.instagramHandle, 100)?.replace(/^@/, '') ?? null,
      stravaUrl: cleanString(body.stravaUrl, 500),
      telegramUrl: cleanString(body.telegramUrl, 500),
      whatsappUrl: cleanString(body.whatsappUrl, 500),
      sourceUrl: cleanString(body.sourceUrl, 500),
      sourceLabel: cleanString(body.sourceLabel, 120) || 'Official page',
      coverImage: cleanString(body.coverImage, 500),
      isActive: body.isActive === undefined ? true : Boolean(body.isActive),
      moderationStatus: 'LIVE' as const,
      isVerified: true,
      verificationStatus: 'VERIFIED' as const,
      lastVerifiedAt: new Date(),
    }

    const community = await prisma.community.upsert({
      where: { slug },
      create: data,
      update: data,
    })

    revalidatePath('/')
    revalidatePath(`/communities/${slug}`)
    revalidatePath('/saved')

    return NextResponse.json({ ok: true, id: community.id, slug: community.slug }, { status: 201 })
  } catch (error) {
    console.error('[api/admin/communities] POST error:', error)
    return NextResponse.json({ error: 'Unable to save community.' }, { status: 500 })
  }
}
