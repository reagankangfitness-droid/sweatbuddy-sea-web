import { prisma } from '@/lib/prisma'
import { getPublishedCommunities } from '@/lib/directory'
import { getLiveScheduleRows } from '@/lib/session-store'
import { getUpcomingSessions } from '@/lib/weekly-sessions'
import { getAreaActivityPulse } from '@/lib/site-presence'
import { communityOwnershipKey, getApprovedCommunityOwnershipKeys } from '@/lib/community-ownership'
import {
  buildLiveMapEvents,
  type LiveBeaconStatus,
  type LivePulseSummary,
  type LiveStatusBeacon,
  type RawUpcomingHostedEvent,
} from '@/lib/live-map'

async function getUpcomingHostedEvents(now: Date): Promise<RawUpcomingHostedEvent[]> {
  try {
    const windowStart = new Date(now.getTime() - 60 * 60 * 1000)
    const windowEnd = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000)

    const rows = await prisma.hostedEvent.findMany({
      where: {
        status: 'PUBLISHED',
        listedOnMap: true,
        startsAt: { gte: windowStart, lte: windowEnd },
      },
      include: {
        host: { select: { name: true, clubName: true, email: true } },
        rsvps: {
          where: {
            OR: [
              { status: 'CONFIRMED' },
              { status: 'WAITLISTED' },
              { status: { in: ['PENDING_PAYMENT', 'OFFERED'] }, expiresAt: { gt: now } },
            ],
          },
          select: { status: true },
        },
      },
      orderBy: { startsAt: 'asc' },
      take: 60,
    })

    const ownershipKeys = await getApprovedCommunityOwnershipKeys(rows.map((row) => row.host.email))

    return rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      category: row.category,
      communitySlug:
        row.communitySlug &&
        ownershipKeys.has(communityOwnershipKey(row.host.email, row.communitySlug))
          ? row.communitySlug
          : null,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      locationName: row.locationName,
      latitude: row.latitude,
      longitude: row.longitude,
      coverImage: row.coverImage,
      paceOrLevel: row.paceOrLevel,
      sweatTags: row.sweatTags,
      soloFriendly: row.soloFriendly,
      capacity: row.capacity,
      priceCents: row.priceCents,
      hostName: row.host.clubName || row.host.name || 'Community Host',
      confirmedCount: row.rsvps.filter((r) => r.status === 'CONFIRMED').length,
      pendingCount: row.rsvps.filter((r) => r.status === 'PENDING_PAYMENT').length,
      offeredCount: row.rsvps.filter((r) => r.status === 'OFFERED').length,
      waitlistCount: row.rsvps.filter((r) => r.status === 'WAITLISTED').length,
    }))
  } catch (error) {
    console.error('[live-home-data] Failed to load upcoming hosted events:', error)
    return []
  }
}

async function getLivePulsesAndBeacons(
  occurrenceKeys: string[],
  now: Date,
): Promise<{
  pulsesByKey: Record<string, LivePulseSummary>
  beaconsByKey: Record<string, LiveStatusBeacon>
}> {
  if (occurrenceKeys.length === 0) {
    return { pulsesByKey: {}, beaconsByKey: {} }
  }

  try {
    const sixHoursAgo = new Date(now.getTime() - 6 * 60 * 60 * 1000)
    const [pulseRows, beaconRows] = await Promise.all([
      prisma.sessionPulse.findMany({
        where: { occurrenceKey: { in: occurrenceKeys } },
        orderBy: { createdAt: 'desc' },
        select: {
          occurrenceKey: true,
          firstName: true,
          goingSolo: true,
        },
      }),
      prisma.sessionStatusBeacon.findMany({
        where: {
          occurrenceKey: { in: occurrenceKeys },
          createdAt: { gte: sixHoursAgo },
        },
        orderBy: { createdAt: 'desc' },
        select: {
          occurrenceKey: true,
          status: true,
          note: true,
          reportedBy: true,
          createdAt: true,
        },
      }),
    ])

    const pulsesByKey: Record<string, LivePulseSummary> = {}
    for (const row of pulseRows) {
      const existing = pulsesByKey[row.occurrenceKey] ?? {
        pulseCount: 0,
        soloCount: 0,
        recentNames: [],
      }
      existing.pulseCount++
      if (row.goingSolo) existing.soloCount++
      if (existing.recentNames.length < 4) {
        existing.recentNames.push(row.firstName)
      }
      pulsesByKey[row.occurrenceKey] = existing
    }

    const beaconsByKey: Record<string, LiveStatusBeacon> = {}
    for (const row of beaconRows) {
      if (beaconsByKey[row.occurrenceKey]) continue
      beaconsByKey[row.occurrenceKey] = {
        status: row.status as LiveBeaconStatus,
        note: row.note,
        reportedBy: row.reportedBy,
        createdAt: row.createdAt.toISOString(),
      }
    }

    return { pulsesByKey, beaconsByKey }
  } catch (error) {
    console.error('[live-home-data] Failed to load live pulses/beacons:', error)
    return { pulsesByKey: {}, beaconsByKey: {} }
  }
}

export async function loadLiveDirectoryData() {
  const now = new Date()
  const [communities, scheduleRows, hostedEvents, initialActivityPulse] = await Promise.all([
    getPublishedCommunities(),
    getLiveScheduleRows(),
    getUpcomingHostedEvents(now),
    getAreaActivityPulse(),
  ])

  const upcomingDays = getUpcomingSessions(scheduleRows, now, 7)
  const occurrences = upcomingDays.flatMap((day) => day.sessions)

  const candidateKeys = [
    ...occurrences.map((occ) => `${occ.id}-${occ.date}`),
    ...hostedEvents.map((h) => `hosted-${h.id}`),
  ]

  const { pulsesByKey, beaconsByKey } = await getLivePulsesAndBeacons(candidateKeys, now)

  const liveEvents = buildLiveMapEvents({
    occurrences,
    communities,
    hostedEvents,
    pulsesByKey,
    beaconsByKey,
  })

  const scrubberDays = upcomingDays.map((day, idx) => {
    const [, m, d] = day.date.split('-').map(Number)
    const shortWd = new Date(Date.UTC(2000, m - 1, d)).toLocaleDateString('en-SG', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    })
    const weekdayShort = day.weekday.charAt(0).toUpperCase() + day.weekday.slice(1)
    return {
      date: day.date,
      label: idx === 0 ? 'Today' : idx === 1 ? 'Tmr' : weekdayShort,
      subLabel: shortWd,
    }
  })

  return {
    nowMs: now.getTime(),
    communities,
    liveEvents,
    scrubberDays,
    initialActivityPulse,
  }
}
