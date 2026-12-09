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
          ? nomination.sourceUrl.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').split(/[/?#]/)[0] || null
          : null

        const created = await prisma.community.upsert({
          where: { slug },
          create: {
            name: nomination.communityName,
            slug,
            description:
              nomination.note ||
              `${nomination.communityName} is a Singapore fitness community.`,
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
      const nextStatus = action === 'dismiss' ? 'DISMISSED' : 'RESOLVED'
      await prisma.directoryReport.update({
        where: { id },
        data: { status: nextStatus },
      })
      return NextResponse.json({ ok: true })
    }

    return NextResponse.json({ error: 'Unsupported inbox action.' }, { status: 400 })
  } catch (error) {
    console.error('[api/admin/inbox] PATCH error:', error)
    return NextResponse.json({ error: 'Unable to update inbox item.' }, { status: 500 })
  }
}
