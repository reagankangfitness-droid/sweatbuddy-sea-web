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
  await prisma.ingestHostRule.upsert({
    where: { hostKey },
    create: { hostKey, hostName: hostName.slice(0, 200), verdict, feedKey },
    update: { verdict, ...(feedKey ? { feedKey } : {}) },
  })
}

async function unauthorized(request: NextRequest) {
  return !(await isAdminRequestAuthorized(request))
}

export async function GET(request: NextRequest) {
  if (await unauthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const sessions = await prisma.directorySession.findMany({
    where: { status: { in: ['LIVE', 'DRAFT'] } },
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

// actions: update | approve | reject | archive | confirm | confirm-all | remove-host-rule
// approve takes trustHost, reject takes blockHost: a standing decision about an unlisted organiser.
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

  if (action === 'update') {
    const parsed = parseSessionInput({ ...existing, ...(body?.data ?? {}) })
    if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })
    const session = await prisma.directorySession.update({
      where: { id },
      data: { ...parsed.data, confirmedAt: existing.status === 'LIVE' ? new Date() : existing.confirmedAt },
    })
    revalidatePath('/this-week')
    return NextResponse.json({ session })
  }

  if (action === 'approve') {
    if (existing.status !== 'DRAFT') return NextResponse.json({ error: 'Only drafts can be approved.' }, { status: 400 })
    await prisma.$transaction(async (tx) => {
      // A RECURRING or ONE_OFF draft with targetId is an edit: retire the session it replaces.
      if (existing.targetId && existing.kind !== 'CANCELLATION') {
        await tx.directorySession.updateMany({ where: { id: existing.targetId, status: 'LIVE' }, data: { status: 'ARCHIVED' } })
      }
      await tx.directorySession.update({ where: { id }, data: { status: 'LIVE', confirmedAt: new Date() } })
    })
    let alsoApproved = 0
    if (body?.trustHost === true && existing.communitySlug === UNLISTED_SLUG && existing.hostName) {
      await setHostRule(existing.hostName, 'TRUSTED', existing.sourceUrl)
      // The organiser's other waiting drafts go live with it.
      const { count } = await prisma.directorySession.updateMany({
        where: { communitySlug: UNLISTED_SLUG, hostName: existing.hostName, status: 'DRAFT', kind: 'ONE_OFF', createdBy: 'agent' },
        data: { status: 'LIVE', confirmedAt: new Date() },
      })
      alsoApproved = count
    }
    revalidatePath('/this-week')
    return NextResponse.json({ ok: true, alsoApproved })
  }

  if (action === 'reject' && body?.blockHost === true && existing.communitySlug === UNLISTED_SLUG && existing.hostName) {
    await setHostRule(existing.hostName, 'BLOCKED', existing.sourceUrl)
    const { count } = await prisma.directorySession.updateMany({
      where: { communitySlug: UNLISTED_SLUG, hostName: existing.hostName, status: 'DRAFT' },
      data: { status: 'REJECTED' },
    })
    revalidatePath('/this-week')
    return NextResponse.json({ ok: true, alsoRejected: Math.max(0, count - 1) })
  }

  const statusFor: Record<string, string> = { reject: 'REJECTED', archive: 'ARCHIVED' }
  if (statusFor[action]) {
    await prisma.directorySession.update({ where: { id }, data: { status: statusFor[action] } })
    revalidatePath('/this-week')
    return NextResponse.json({ ok: true })
  }

  if (action === 'confirm') {
    await prisma.directorySession.update({ where: { id }, data: { confirmedAt: new Date() } })
    revalidatePath('/this-week')
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
}
