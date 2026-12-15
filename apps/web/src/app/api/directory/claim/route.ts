import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCommunityBySlug } from '@/lib/directory'
import { checkApiRateLimit } from '@/lib/rate-limit'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(request: NextRequest) {
  const limited = await checkApiRateLimit(request, 'report')
  if (limited) return limited
  try {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid claim payload.' }, { status: 400 })
    }

    const communitySlug =
      typeof body.communitySlug === 'string' ? body.communitySlug.trim().slice(0, 160) : ''
    const organizerName =
      typeof body.organizerName === 'string' ? body.organizerName.trim().slice(0, 120) : ''
    const organizerEmail =
      typeof body.organizerEmail === 'string'
        ? body.organizerEmail.trim().toLowerCase().slice(0, 255)
        : ''
    const proofHandle =
      typeof body.proofHandle === 'string' ? body.proofHandle.trim().slice(0, 200) : ''
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : ''

    if (!communitySlug) {
      return NextResponse.json({ error: 'Community slug is required.' }, { status: 400 })
    }
    if (organizerName.length < 2) {
      return NextResponse.json({ error: 'Please enter your name.' }, { status: 400 })
    }
    if (!EMAIL_RE.test(organizerEmail)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 })
    }
    if (proofHandle.length < 2) {
      return NextResponse.json(
        {
          error:
            'Add your club Instagram, Strava, Telegram, or website so we can verify ownership.',
        },
        { status: 400 },
      )
    }

    const community = await getCommunityBySlug(communitySlug)
    if (!community) {
      return NextResponse.json({ error: 'Community not found.' }, { status: 404 })
    }

    const detailsLines = [
      `Organizer: ${organizerName}`,
      `Verification handle/link: ${proofHandle}`,
      note ? `Note: ${note}` : null,
    ].filter(Boolean)

    const record = await prisma.directoryReport.create({
      data: {
        communitySlug: community.slug,
        communityName: community.name,
        issueType: 'claim_club',
        details: detailsLines.join('\n'),
        reporterEmail: organizerEmail,
        status: 'OPEN',
      },
    })

    return NextResponse.json(
      {
        ok: true,
        id: record.id,
        status: 'pending_review',
        hostNewUrl: '/host/new',
      },
      { status: 201 },
    )
  } catch (error) {
    console.error('[api/directory/claim] error:', error)
    return NextResponse.json({ error: 'Unable to submit claim right now.' }, { status: 500 })
  }
}
