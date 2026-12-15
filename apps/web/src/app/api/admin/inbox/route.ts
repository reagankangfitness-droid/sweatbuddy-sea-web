import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { isAdminRequestAuthorized } from '@/lib/admin-auth'
import { normalizeCategorySlug } from '@/lib/directory-constants'

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
}

export async function PATCH(request: NextRequest) {
  if (!(await isAdminRequestAuthorized(request))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json().catch(() => null)
    const kind = body?.kind
    const id = typeof body?.id === 'string' ? body.id : ''
    const action = typeof body?.action === 'string' ? body.action : ''

    if (!id || !action) {
      return NextResponse.json({ error: 'Missing id or action.' }, { status: 400 })
    }

    if (kind === 'nomination') {
      const nomination = await prisma.communityNomination.findUnique({ where: { id } })
      if (!nomination) {
        return NextResponse.json({ error: 'Nomination not found.' }, { status: 404 })
      }

      if (action === 'approve') {
        const slug = slugify(nomination.communityName)
        const singapore = await prisma.city.findUnique({
          where: { slug: 'singapore' },
          select: { id: true },
        })
        const isInstagram = nomination.sourceUrl.toLowerCase().includes('instagram.com')
        const instagramHandle = isInstagram
          ? nomination.sourceUrl
              .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
              .split(/[/?#]/)[0] || null
          : null

        const created = await prisma.community.upsert({
          where: { slug },
          create: {
            name: nomination.communityName,
            slug,
            description:
              nomination.note || `${nomination.communityName} is a Singapore fitness community.`,
            category: normalizeCategorySlug(nomination.category),
            cityId: singapore?.id ?? null,
            region: 'central',
            usualArea: 'Singapore',
            usualSchedule: 'Check official page for weekly schedule',
            joinPlatform: isInstagram ? 'instagram' : 'website',
            communityLink: nomination.sourceUrl,
            websiteUrl: isInstagram ? null : nomination.sourceUrl,
            instagramHandle,
            sourceUrl: nomination.sourceUrl,
            sourceLabel: isInstagram ? 'Instagram' : 'Official website',
            priceType: 'free',
            beginnerFriendly: true,
            soloFriendly: true,
            isActive: true,
            moderationStatus: 'LIVE',
            isVerified: true,
            verificationStatus: 'VERIFIED',
            lastVerifiedAt: new Date(),
          },
          update: {
            lastVerifiedAt: new Date(),
            isActive: true,
            moderationStatus: 'LIVE',
          },
        })

        await prisma.communityNomination.update({
          where: { id },
          data: {
            status: 'APPROVED',
            moderationStatus: 'LIVE',
            communityId: created.id,
            reviewedAt: new Date(),
          },
        })

        revalidatePath('/')
        revalidatePath(`/communities/${created.slug}`)
        return NextResponse.json({ ok: true, communitySlug: created.slug })
      }

      if (action === 'reject') {
        await prisma.communityNomination.update({
          where: { id },
          data: {
            status: 'REJECTED',
            moderationStatus: 'REJECTED',
            reviewedAt: new Date(),
          },
        })
        return NextResponse.json({ ok: true })
      }
    }

    if (kind === 'report') {
      const report = await prisma.directoryReport.findUnique({ where: { id } })
      if (!report) {
        return NextResponse.json({ error: 'Report not found.' }, { status: 404 })
      }

      if (action === 'approve_claim') {
        if (
          report.issueType !== 'claim_club' ||
          !report.reporterEmail ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(report.reporterEmail)
        ) {
          return NextResponse.json(
            { error: 'A valid club claim and host email are required.' },
            { status: 400 },
          )
        }
        const community = await prisma.community.findUnique({
          where: { slug: report.communitySlug },
          select: { slug: true },
        })
        if (!community) {
          return NextResponse.json({ error: 'Community not found.' }, { status: 404 })
        }
        await prisma.directoryReport.update({
          where: { id },
          data: { status: 'APPROVED', reporterEmail: report.reporterEmail.trim().toLowerCase() },
        })
        revalidatePath('/')
        revalidatePath('/map')
        revalidatePath('/host/new')
        return NextResponse.json({ ok: true })
      }

      if (action === 'verify_schedule') {
        if (!['schedule_confirmation', 'schedule_confirmed'].includes(report.issueType)) {
          return NextResponse.json(
            { error: 'Only schedule reports can verify a schedule.' },
            { status: 400 },
          )
        }
        const community = await prisma.community.findUnique({
          where: { slug: report.communitySlug },
          select: { slug: true },
        })
        if (!community) {
          return NextResponse.json({ error: 'Community not found.' }, { status: 404 })
        }
        const now = new Date()
        await prisma.$transaction([
          prisma.directorySession.updateMany({
            where: { communitySlug: community.slug, status: 'LIVE' },
            data: { confirmedAt: now },
          }),
          prisma.community.update({
            where: { slug: community.slug },
            data: { lastVerifiedAt: now },
          }),
          prisma.directoryReport.update({ where: { id }, data: { status: 'RESOLVED' } }),
        ])
        revalidatePath('/')
        revalidatePath('/map')
        revalidatePath('/this-week')
        revalidatePath(`/communities/${community.slug}`)
        return NextResponse.json({ ok: true })
      }

      if (action !== 'resolve' && action !== 'dismiss') {
        return NextResponse.json({ error: 'Unsupported report action.' }, { status: 400 })
      }
      // Closing an ordinary report never creates a club ownership grant.
      const nextStatus = action === 'dismiss' ? 'DISMISSED' : 'RESOLVED'
      await prisma.directoryReport.update({
        where: { id },
        data: { status: nextStatus },
      })
      revalidatePath('/')
      revalidatePath('/map')
      return NextResponse.json({ ok: true })
    }

    return NextResponse.json({ error: 'Unsupported inbox action.' }, { status: 400 })
  } catch (error) {
    console.error('[api/admin/inbox] PATCH error:', error)
    return NextResponse.json({ error: 'Unable to update inbox item.' }, { status: 500 })
  }
}
