import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { VIBE_TAG_OPTIONS } from '@/lib/host-trust-shared'
import { getCurrentHost } from '@/lib/host-auth'

export const runtime = 'nodejs'

const ALLOWED_TAGS = new Set<string>(VIBE_TAG_OPTIONS.map((t) => t.slug))

const feedbackSchema = z.object({
  ticketCode: z.string().trim().min(3).max(40),
  wouldJoinAgain: z.boolean(),
  vibeTags: z.array(z.string().trim().max(40)).max(6).optional().default([]),
  privateNote: z.string().trim().max(600).optional().or(z.literal('')),
})

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const account = await getCurrentHost(request)
  if (!account) {
    return NextResponse.json(
      { error: 'Sign in with your ticket email to leave feedback.', requiresSignIn: true },
      { status: 401 },
    )
  }
  const { slug } = await context.params

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const parsed = feedbackSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Please check your feedback fields.' },
      { status: 400 },
    )
  }

  const { ticketCode, wouldJoinAgain, vibeTags, privateNote } = parsed.data

  const rsvp = await prisma.eventRsvp.findUnique({
    where: { ticketCode },
    include: {
      hostedEvent: {
        select: { id: true, slug: true, hostId: true },
      },
    },
  })

  if (!rsvp || rsvp.hostedEvent.slug !== slug) {
    return NextResponse.json({ error: 'Ticket not found for this session.' }, { status: 404 })
  }

  if (rsvp.email.trim().toLowerCase() !== account.email.trim().toLowerCase()) {
    return NextResponse.json(
      { error: 'Sign in with the email used for this ticket.', requiresSignIn: true },
      { status: 403 },
    )
  }

  // Strictly check-in gated: prevents bots/competitors from rating hosts without attending IRL
  if (rsvp.status !== 'CONFIRMED' || !rsvp.checkedInAt) {
    return NextResponse.json(
      { error: "Feedback unlocks once you've checked in at the door." },
      { status: 403 },
    )
  }

  const cleanTags = Array.from(new Set(vibeTags.filter((tag) => ALLOWED_TAGS.has(tag))))
  const cleanNote = privateNote?.trim() || null

  const saved = await prisma.eventFeedback.upsert({
    where: { rsvpId: rsvp.id },
    create: {
      hostedEventId: rsvp.hostedEvent.id,
      hostId: rsvp.hostedEvent.hostId,
      rsvpId: rsvp.id,
      wouldJoinAgain,
      vibeTags: cleanTags,
      privateNote: cleanNote,
    },
    update: {
      wouldJoinAgain,
      vibeTags: cleanTags,
      privateNote: cleanNote,
    },
    select: {
      id: true,
      wouldJoinAgain: true,
      vibeTags: true,
      privateNote: true,
      updatedAt: true,
    },
  })

  return NextResponse.json({
    ok: true,
    feedback: {
      id: saved.id,
      wouldJoinAgain: saved.wouldJoinAgain,
      vibeTags: saved.vibeTags,
      privateNote: saved.privateNote,
      updatedAt: saved.updatedAt.toISOString(),
    },
  })
}
