import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { getCommunityBySlug } from '@/lib/directory'
import { getCurrentHost } from '@/lib/host-auth'
import { isAdminRequestAuthorized } from '@/lib/admin-auth'
import { hasApprovedCommunityOwnership } from '@/lib/community-ownership'
import { checkApiRateLimit } from '@/lib/rate-limit'

export async function POST(request: NextRequest) {
  const limited = await checkApiRateLimit(request, 'report')
  if (limited) return limited
  try {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 })
    }

    const communitySlug =
      typeof body.communitySlug === 'string' ? body.communitySlug.trim().slice(0, 160) : ''
    const organizerContact =
      typeof body.organizerContact === 'string' ? body.organizerContact.trim().slice(0, 200) : ''
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : ''

    if (!communitySlug) {
      return NextResponse.json({ error: 'Community slug is required.' }, { status: 400 })
    }
    if (organizerContact.length < 3) {
      return NextResponse.json(
        { error: 'Enter your email or @handle to confirm this schedule.' },
        { status: 400 },
      )
    }

    const community = await getCommunityBySlug(communitySlug)
    if (!community) {
      return NextResponse.json({ error: 'Community not found.' }, { status: 404 })
    }

    const isAdmin = await isAdminRequestAuthorized(request)
    const host = isAdmin ? null : await getCurrentHost(request)
    const authorized = isAdmin || (await hasApprovedCommunityOwnership(host, community.slug))
    const reportData = {
      communitySlug: community.slug,
      communityName: community.name,
      issueType: 'schedule_confirmation',
      details: [
        `Submitted by: ${host?.email ?? organizerContact}`,
        note ? `Update note: ${note}` : 'Submitter says the weekly schedule is current.',
      ].join('\n'),
      reporterEmail:
        host?.email ??
        (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(organizerContact)
          ? organizerContact.toLowerCase()
          : null),
      status: authorized ? 'RESOLVED' : 'OPEN',
    }

    if (!authorized) {
      const report = await prisma.directoryReport.create({ data: reportData })
      return NextResponse.json(
        { ok: true, id: report.id, verified: false, status: 'pending_review' },
        { status: 202 },
      )
    }

    const now = new Date()
    await prisma.$transaction([
      prisma.directorySession.updateMany({
        where: {
          communitySlug: community.slug,
          status: 'LIVE',
        },
        data: { confirmedAt: now },
      }),
      prisma.community.updateMany({
        where: { slug: community.slug },
        data: { lastVerifiedAt: now },
      }),
      prisma.directoryReport.create({
        data: reportData,
      }),
    ])

    revalidatePath('/this-week')
    revalidatePath('/map')
    revalidatePath(`/communities/${community.slug}`)

    return NextResponse.json({
      ok: true,
      verified: true,
      confirmedAt: now.toISOString(),
    })
  } catch (error) {
    console.error('[api/directory/confirm-schedule] error:', error)
    return NextResponse.json({ error: 'Unable to confirm schedule right now.' }, { status: 500 })
  }
}
