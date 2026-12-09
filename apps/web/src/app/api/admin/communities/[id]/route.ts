import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { isAdminRequestAuthorized } from '@/lib/admin-auth'
import { normalizeCategorySlug } from '@/lib/directory-constants'

function cleanString(value: unknown, max = 500): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, max) : null
}

function cleanStringArray(value: unknown): string[] | undefined {
  if (value === undefined) return undefined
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
  return undefined
}

function cleanNumber(value: unknown): number | null | undefined {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  const parsed = typeof value === 'number' ? value : Number(String(value).trim())
  return Number.isFinite(parsed) ? parsed : null
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminRequestAuthorized(request))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { id } = await context.params
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 })
    }

    if (body.action === 'verify_now') {
      const updated = await prisma.community.update({
        where: { id },
        data: { lastVerifiedAt: new Date(), isVerified: true, verificationStatus: 'VERIFIED' },
        select: { id: true, slug: true, lastVerifiedAt: true },
      })
      revalidatePath('/')
      revalidatePath(`/communities/${updated.slug}`)
      return NextResponse.json({ ok: true, community: updated })
    }

    if (body.action === 'toggle_active') {
      const current = await prisma.community.findUnique({
        where: { id },
        select: { isActive: true, slug: true },
      })
      if (!current) {
        return NextResponse.json({ error: 'Community not found.' }, { status: 404 })
      }
      const nextActive = !current.isActive
      const updated = await prisma.community.update({
        where: { id },
        data: {
          isActive: nextActive,
          moderationStatus: nextActive ? 'LIVE' : 'UNDER_REVIEW',
        },
        select: { id: true, slug: true, isActive: true },
      })
      revalidatePath('/')
      revalidatePath(`/communities/${updated.slug}`)
      return NextResponse.json({ ok: true, community: updated })
    }

    const updateData: Record<string, unknown> = {}
    const assign = (key: string, value: unknown) => {
      if (value !== undefined) updateData[key] = value
    }

    assign('name', cleanString(body.name, 160))
    assign('description', cleanString(body.description, 4000))
    if (body.category !== undefined) {
      updateData.category = normalizeCategorySlug(cleanString(body.category, 60))
    }
    assign('region', cleanString(body.region, 80))
    assign('usualArea', cleanString(body.usualArea, 160))
    assign('meetingPoint', cleanString(body.meetingPoint, 240))
    assign('latitude', cleanNumber(body.latitude))
    assign('longitude', cleanNumber(body.longitude))
    assign('usualSchedule', cleanString(body.usualSchedule, 220))
    assign('scheduleDays', cleanStringArray(body.scheduleDays))
    assign('scheduleTimeOfDay', cleanStringArray(body.scheduleTimeOfDay))
    assign('paceOrLevel', cleanString(body.paceOrLevel, 180))
    assign('priceType', cleanString(body.priceType, 40))
    assign('priceDetails', cleanString(body.priceDetails, 240))
    if (typeof body.beginnerFriendly === 'boolean') updateData.beginnerFriendly = body.beginnerFriendly
    if (typeof body.soloFriendly === 'boolean') updateData.soloFriendly = body.soloFriendly
    assign('bestFor', cleanString(body.bestFor, 1000))
    assign('whatToExpect', cleanString(body.whatToExpect, 1500))
    assign('vibeTags', cleanStringArray(body.vibeTags))
    assign('joinPlatform', cleanString(body.joinPlatform, 40))
    assign('communityLink', cleanString(body.communityLink ?? body.primaryJoinUrl, 500))
    assign('websiteUrl', cleanString(body.websiteUrl, 500))
    const ig = cleanString(body.instagramHandle, 100)
    if (ig !== undefined) updateData.instagramHandle = ig ? ig.replace(/^@/, '') : null
    assign('stravaUrl', cleanString(body.stravaUrl, 500))
    assign('telegramUrl', cleanString(body.telegramUrl, 500))
    assign('whatsappUrl', cleanString(body.whatsappUrl, 500))
    assign('sourceUrl', cleanString(body.sourceUrl, 500))
    assign('sourceLabel', cleanString(body.sourceLabel, 120))
    assign('coverImage', cleanString(body.coverImage, 500))
    if (typeof body.isActive === 'boolean') {
      updateData.isActive = body.isActive
      updateData.moderationStatus = body.isActive ? 'LIVE' : 'UNDER_REVIEW'
    }
    if (body.markVerified !== false) {
      updateData.lastVerifiedAt = new Date()
      updateData.isVerified = true
      updateData.verificationStatus = 'VERIFIED'
    }

    const updated = await prisma.community.update({
      where: { id },
      data: updateData,
      select: { id: true, slug: true },
    })

    revalidatePath('/')
    revalidatePath(`/communities/${updated.slug}`)
    revalidatePath('/saved')

    return NextResponse.json({ ok: true, community: updated })
  } catch (error) {
    console.error('[api/admin/communities/[id]] PATCH error:', error)
    return NextResponse.json({ error: 'Unable to update community.' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminRequestAuthorized(request))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { id } = await context.params
    const existing = await prisma.community.findUnique({
      where: { id },
      select: { slug: true },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Community not found.' }, { status: 404 })
    }

    await prisma.community.delete({ where: { id } })
    revalidatePath('/')
    revalidatePath(`/communities/${existing.slug}`)
    revalidatePath('/saved')

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[api/admin/communities/[id]] DELETE error:', error)
    return NextResponse.json({ error: 'Unable to delete community.' }, { status: 500 })
  }
}
