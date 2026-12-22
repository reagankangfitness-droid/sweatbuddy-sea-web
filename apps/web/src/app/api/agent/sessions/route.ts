import { timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPublishedCommunities } from '@/lib/directory'
import { parseSessionInput } from '@/lib/session-store'
import { ROTATING_CLUBS, SG_HOLIDAYS } from '@/lib/weekly-sessions'

// Endpoint for the weekly research agent. It can READ the live schedule and
// CREATE DRAFTS only. Nothing it sends goes live until an admin approves it in /admin.

function isAgentAuthorized(request: NextRequest): boolean {
  const expected = process.env.AGENT_API_TOKEN
  if (!expected || expected.length < 32) return false
  const header = request.headers.get('authorization') ?? ''
  const provided = header.startsWith('Bearer ') ? header.slice(7) : ''
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function GET(request: NextRequest) {
  if (!isAgentAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const [communities, sessions] = await Promise.all([
    getPublishedCommunities(),
    prisma.directorySession.findMany({ where: { status: { in: ['LIVE', 'DRAFT'] } } }),
  ])
  return NextResponse.json({
    communities: communities.map((c) => ({
      slug: c.slug,
      name: c.name,
      category: c.category,
      usualSchedule: c.usualSchedule,
      meetingPoint: c.meetingPoint,
      joinUrl: c.primaryJoinUrl,
      websiteUrl: c.websiteUrl,
      instagramHandle: c.instagramHandle,
      sourceUrl: c.sourceUrl,
    })),
    liveSessions: sessions.filter((s) => s.status === 'LIVE'),
    pendingDrafts: sessions.filter((s) => s.status === 'DRAFT'),
    rotatingClubs: ROTATING_CLUBS,
    holidays: SG_HOLIDAYS,
  })
}

export async function POST(request: NextRequest) {
  if (!isAgentAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const drafts: unknown[] = Array.isArray(body?.drafts) ? body.drafts.slice(0, 50) : []
  if (drafts.length === 0) return NextResponse.json({ error: 'Send { drafts: [...] }.' }, { status: 400 })

  const liveSlugs = new Set((await getPublishedCommunities()).map((c) => c.slug))
  const results: { index: number; status: 'created' | 'duplicate' | 'error'; id?: string; error?: string }[] = []

  for (const [index, raw] of drafts.entries()) {
    const parsed = parseSessionInput((raw ?? {}) as Record<string, unknown>)
    if ('error' in parsed) {
      results.push({ index, status: 'error', error: parsed.error })
      continue
    }
    const d = parsed.data
    if (!liveSlugs.has(d.communitySlug)) {
      results.push({ index, status: 'error', error: `Unknown communitySlug: ${d.communitySlug}` })
      continue
    }
    if (!d.sourceUrl || !d.reason) {
      results.push({ index, status: 'error', error: 'sourceUrl and reason are required for agent drafts.' })
      continue
    }
    const duplicate = await prisma.directorySession.findFirst({
      where: {
        status: { in: ['DRAFT', 'HELD', 'REJECTED'] },
        communitySlug: d.communitySlug,
        kind: d.kind,
        weekday: d.weekday,
        eventDate: d.eventDate,
        startTime: d.startTime,
        targetId: d.targetId,
      },
      select: { id: true },
    })
    if (duplicate) {
      results.push({ index, status: 'duplicate', id: duplicate.id })
      continue
    }
    const created = await prisma.directorySession.create({
      data: { ...d, status: 'DRAFT', createdBy: 'agent' },
      select: { id: true },
    })
    results.push({ index, status: 'created', id: created.id })
  }

  return NextResponse.json({
    created: results.filter((r) => r.status === 'created').length,
    results,
  })
}
