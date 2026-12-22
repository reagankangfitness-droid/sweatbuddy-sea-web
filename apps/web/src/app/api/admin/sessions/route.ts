import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { isAdminRequestAuthorized } from '@/lib/admin-auth'
import { parseSessionInput } from '@/lib/session-store'
import { hostRuleKey } from '@/lib/ingest/curation-bar'
import { UNLISTED_SLUG } from '@/lib/ingest/publish-plan'
import { meetupGroupFromUrl } from '@/lib/ingest/sources/meetup'

/** Record the admin's standing decision about an organiser that is not a listed community. */
async function setHostRule(hostName: string, verdict: 'TRUSTED' | 'BLOCKED', sourceUrl: string | null) {
  const group = sourceUrl && /meetup\.com/.test(sourceUrl) ? meetupGroupFromUrl(sourceUrl) : null
  const feedKey = group ? `meetup:${group.toLowerCase()}` : null
  const hostKey = hostRuleKey(hostName)
  // A second reviewer must explicitly remove an existing decision before changing it.
  const result = await prisma.ingestHostRule.createMany({
    data: [{ hostKey, hostName: hostName.slice(0, 200), verdict, feedKey }],
    skipDuplicates: true,
  })
  return result.count === 1
}

async function unauthorized(request: NextRequest) {
  return !(await isAdminRequestAuthorized(request))
}

export async function GET(request: NextRequest) {
  if (await unauthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const sessions = await prisma.directorySession.findMany({
    where: { status: 'LIVE' },
    orderBy: [{ status: 'asc' }, { communitySlug: 'asc' }, { weekday: 'asc' }, { startTime: 'asc' }],
  })
  const hostRules = await prisma.ingestHostRule.findMany({ orderBy: [{ verdict: 'desc' }, { hostName: 'asc' }] }).catch(() => [])
  return NextResponse.json({ sessions, hostRules })
}

// Admin-created sessions go live immediately.
export async function POST(request: NextRequest) {
  if (await unauthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const parsed = parseSessionInput(body ?? {})
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const session = await prisma.directorySession.create({
    data: { ...parsed.data, status: 'LIVE', createdBy: 'admin', confirmedAt: new Date() },
  })
  revalidatePath('/this-week')
  return NextResponse.json({ session })
}

export async function PATCH(request: NextRequest) {
  if (await unauthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const action = typeof body?.action === 'string' ? body.action : ''
  const id = typeof body?.id === 'string' ? body.id : ''

  if (action === 'confirm-all') {
    const { count } = await prisma.directorySession.updateMany({
      where: { status: 'LIVE', kind: 'RECURRING' },
      data: { confirmedAt: new Date() },
    })
    revalidatePath('/this-week')
    return NextResponse.json({ ok: true, count })
  }

  if (action === 'remove-host-rule') {
    const ruleId = typeof body?.ruleId === 'string' ? body.ruleId : ''
    await prisma.ingestHostRule.deleteMany({ where: { id: ruleId } })
    return NextResponse.json({ ok: true })
  }

  const existing = id ? await prisma.directorySession.findUnique({ where: { id } }) : null
  if (!existing) return NextResponse.json({ error: 'Session not found.' }, { status: 404 })

  if (action === 'trust-host' || action === 'block-host') {
    const trust = action === 'trust-host'
    const review = await prisma.curationReview.findUnique({ where: { sessionId: id } })
    if (existing.communitySlug !== UNLISTED_SLUG || !existing.hostName || existing.hostedEventId ||
        existing.status !== (trust ? 'LIVE' : 'REJECTED') ||
        review?.action !== (trust ? 'APPROVED' : 'REJECTED') ||
        review.sessionVersion.toISOString() !== body.version || existing.updatedAt.toISOString() !== body.version) {
      return NextResponse.json({ error: 'Refresh the organiser decision before continuing.' }, { status: 409 })
    }
    if (!(await setHostRule(existing.hostName, trust ? 'TRUSTED' : 'BLOCKED', existing.sourceUrl))) {
      return NextResponse.json({ error: 'This organiser already has a decision. Refresh to see it.' }, { status: 409 })
    }
    return NextResponse.json({ ok: true })
  }

  if (existing.status !== 'LIVE') {
    return NextResponse.json({ error: 'Review drafts in the curation assistant.' }, { status: 409 })
  }
  if (action === 'update') {
    const parsed = parseSessionInput({ ...existing, ...(body?.data ?? {}) })
    if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })
    const session = await prisma.directorySession.update({
      where: { id, status: 'LIVE' },
      data: { ...parsed.data, confirmedAt: new Date() },
    })
    revalidatePath('/this-week')
    return NextResponse.json({ session })
  }

  if (action === 'archive') {
    await prisma.directorySession.updateMany({ where: { id, status: 'LIVE' }, data: { status: 'ARCHIVED' } })
    revalidatePath('/this-week')
    return NextResponse.json({ ok: true })
  }

  if (action === 'confirm') {
    await prisma.directorySession.update({ where: { id, status: 'LIVE' }, data: { confirmedAt: new Date() } })
    revalidatePath('/this-week')
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
}
