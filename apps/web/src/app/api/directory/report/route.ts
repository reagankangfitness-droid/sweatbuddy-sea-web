import { NextRequest, NextResponse } from 'next/server'
import { checkApiRateLimit } from '@/lib/rate-limit'
import { prisma } from '@/lib/prisma'

const ALLOWED_ISSUES = new Set([
  'schedule_changed',
  'broken_link',
  'inactive_club',
  'pricing_changed',
  'organizer_update',
  'claim_club',
  'schedule_confirmed',
  'other',
  'outdated',
])

export async function POST(request: NextRequest) {
  const limited = await checkApiRateLimit(request, 'report')
  if (limited) return limited

  try {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid report payload.' }, { status: 400 })
    }

    const communitySlug =
      typeof body.communitySlug === 'string' ? body.communitySlug.trim().slice(0, 160) : ''
    const communityName =
      typeof body.communityName === 'string' ? body.communityName.trim().slice(0, 160) : ''
    const rawIssue = typeof body.issueType === 'string' ? body.issueType.trim() : 'outdated'
    const issueType = ALLOWED_ISSUES.has(rawIssue) ? rawIssue : 'outdated'
    const details = typeof body.details === 'string' ? body.details.trim().slice(0, 1500) : null
    const reporterEmail =
      typeof body.reporterEmail === 'string' ? body.reporterEmail.trim().slice(0, 255) : null

    if (!communitySlug || !communityName) {
      return NextResponse.json({ error: 'Community information is required.' }, { status: 400 })
    }

    const report = await prisma.directoryReport.create({
      data: {
        communitySlug,
        communityName,
        issueType,
        details: details || null,
        reporterEmail: reporterEmail || null,
        status: 'OPEN',
      },
    })

    return NextResponse.json({ ok: true, id: report.id }, { status: 201 })
  } catch (error) {
    console.error('[api/directory/report] error:', error)
    return NextResponse.json({ error: 'Unable to submit report right now.' }, { status: 500 })
  }
}
