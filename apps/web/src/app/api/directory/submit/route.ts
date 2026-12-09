import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { normalizeCategorySlug } from '@/lib/directory-constants'

function normalizeUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    const parsed = new URL(withScheme)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return parsed.toString()
  } catch {
    return null
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 })
    }

    const mode = body.mode === 'update' ? 'update' : 'suggest'
    const communityName =
      typeof body.communityName === 'string' ? body.communityName.trim().slice(0, 160) : ''
    const sourceUrl =
      typeof body.sourceUrl === 'string' ? normalizeUrl(body.sourceUrl) : null
    const category = normalizeCategorySlug(
      typeof body.category === 'string' ? body.category : 'running',
    )
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 2000) : ''
    const submitterName =
      typeof body.submitterName === 'string' ? body.submitterName.trim().slice(0, 160) : null
    const submitterEmail =
      typeof body.submitterEmail === 'string' ? body.submitterEmail.trim().slice(0, 255) : null

    if (communityName.length < 2) {
      return NextResponse.json({ error: 'Please enter a community name.' }, { status: 400 })
    }

    if (!sourceUrl) {
      return NextResponse.json(
        { error: 'Please include a valid official URL (Instagram, website, Telegram, or Strava).' },
        { status: 400 },
      )
    }

    if (mode === 'update') {
      const slug =
        typeof body.communitySlug === 'string' && body.communitySlug.trim()
          ? body.communitySlug.trim().slice(0, 160)
          : communityName.toLowerCase().replace(/[^a-z0-9]+/g, '-')

      const report = await prisma.directoryReport.create({
        data: {
          communitySlug: slug,
          communityName,
          issueType: 'organizer_update',
          details: [sourceUrl ? `Link: ${sourceUrl}` : '', note].filter(Boolean).join('\n'),
          reporterEmail: submitterEmail || null,
          status: 'OPEN',
        },
      })

      return NextResponse.json({ ok: true, id: report.id, type: 'update' }, { status: 201 })
    }

    const existing = await prisma.communityNomination.findUnique({
      where: { sourceUrl },
      select: { id: true },
    })

    if (existing) {
      await prisma.communityNomination.update({
        where: { id: existing.id },
        data: {
          communityName,
          category,
          note: note || undefined,
          submitterName: submitterName || undefined,
          submitterEmail: submitterEmail || undefined,
          status: 'PENDING',
        },
      })
      return NextResponse.json({ ok: true, id: existing.id, type: 'suggest' }, { status: 200 })
    }

    const nomination = await prisma.communityNomination.create({
      data: {
        communityName,
        city: 'Singapore',
        category,
        sourceUrl,
        note: note || null,
        submitterName: submitterName || null,
        submitterEmail: submitterEmail || null,
        status: 'PENDING',
        moderationStatus: 'UNDER_REVIEW',
      },
    })

    return NextResponse.json({ ok: true, id: nomination.id, type: 'suggest' }, { status: 201 })
  } catch (error) {
    console.error('[api/directory/submit] error:', error)
    return NextResponse.json({ error: 'Unable to save submission right now.' }, { status: 500 })
  }
}
