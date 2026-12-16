import type { DirectoryCommunity } from './directory'
import { expandDirectorySchedule, getUpcomingHostedEvents } from './live-home-data'
import { buildLiveMapEvents, type LiveMapEvent } from './live-map'
import { prisma } from './prisma'
import type { ScheduleRow } from './weekly-sessions'

async function hostedSchedule(slug: string, now: Date) {
  try {
    // Filter by current grants before taking six, so unrelated or revoked
    // hosts cannot displace this club's upcoming sessions.
    const grants = await prisma.directoryReport.findMany({
      where: { communitySlug: slug, issueType: 'claim_club', status: 'APPROVED' },
      select: { reporterEmail: true },
    })
    const approvedEmails = [
      ...new Set(
        grants.flatMap(({ reporterEmail }) =>
          reporterEmail?.trim() ? [reporterEmail.trim().toLowerCase()] : [],
        ),
      ),
    ]
    return approvedEmails.length ? getUpcomingHostedEvents(now, { slug, approvedEmails }) : []
  } catch (error) {
    console.error('[club-schedule] Failed to load club approvals:', error)
    return []
  }
}

async function directorySchedule(slug: string): Promise<ScheduleRow[]> {
  try {
    // Use live rows for this club only. Missing data must not create new dates
    // from a seed schedule or the club's free-text description.
    const rows = await prisma.directorySession.findMany({
      where: { communitySlug: slug, status: 'LIVE' },
      select: {
        id: true,
        communitySlug: true,
        kind: true,
        weekday: true,
        eventDate: true,
        startTime: true,
        endTime: true,
        title: true,
        place: true,
        note: true,
        pausedUntil: true,
        targetId: true,
        hostedEventId: true,
        sourceUrl: true,
        confirmedAt: true,
      },
    })
    return rows.flatMap((row) => {
      const { kind } = row
      return kind === 'RECURRING' || kind === 'CANCELLATION' || kind === 'ONE_OFF'
        ? [{ ...row, kind }]
        : []
    })
  } catch (error) {
    console.error('[club-schedule] Failed to load directory sessions:', error)
    return []
  }
}

export async function loadClubSchedule(community: DirectoryCommunity): Promise<{
  events: LiveMapEvent[]
  nowMs: number
  freshestConfirmedIso: string | null
}> {
  const now = new Date()
  const [rows, hostedEvents] = await Promise.all([
    directorySchedule(community.slug),
    hostedSchedule(community.slug, now),
  ])
  const { occurrences } = expandDirectorySchedule(rows, now)
  const events = buildLiveMapEvents({
    now,
    communities: [community],
    occurrences,
    hostedEvents,
  }).filter((event) => event.clubSlug === community.slug)
  const confirmed = [community.lastVerifiedAt, ...rows.map((row) => row.confirmedAt)]
    .flatMap((value) => (value ? [new Date(value).getTime()] : []))
    .filter(Number.isFinite)
  return {
    events,
    nowMs: now.getTime(),
    freshestConfirmedIso: confirmed.length ? new Date(Math.max(...confirmed)).toISOString() : null,
  }
}
