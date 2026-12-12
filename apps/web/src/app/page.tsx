import { prisma } from '@/lib/prisma'
import { getPublishedCommunities } from '@/lib/directory'
import { getLiveScheduleRows } from '@/lib/session-store'
import { getUpcomingSessions } from '@/lib/weekly-sessions'
import { getAreaActivityPulse } from '@/lib/site-presence'
import {
  buildLiveMapEvents,
  type LiveBeaconStatus,
  type LivePulseSummary,
  type LiveStatusBeacon,
  type RawUpcomingHostedEvent,
} from '@/lib/live-map'
import { LiveRadarHome } from '@/components/directory/LiveRadarHome'

export const revalidate = 30

interface HomeSearchParams {
  view?: string
  q?: string
  category?: string
  region?: string
  when?: string
  beginner?: string
  solo?: string
  free?: string
  fit?: string
  price?: string
}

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
        host: { select: { name: true, clubName: true } },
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

    return rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      category: row.category,
      communitySlug: row.communitySlug,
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
    console.error('[home] Failed to load upcoming hosted events:', error)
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
      if (beaconsByKey[row.occurrenceKey]) continue // ordered desc -> first is latest
      beaconsByKey[row.occurrenceKey] = {
        status: row.status as LiveBeaconStatus,
        note: row.note,
        reportedBy: row.reportedBy,
        createdAt: row.createdAt.toISOString(),
      }
    }

    return { pulsesByKey, beaconsByKey }
  } catch (error) {
    console.error('[home] Failed to load live pulses/beacons:', error)
    return { pulsesByKey: {}, beaconsByKey: {} }
  }
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<HomeSearchParams>
}) {
  const now = new Date()
  const [communities, scheduleRows, hostedEvents, params, initialActivityPulse] = await Promise.all([
    getPublishedCommunities(),
    getLiveScheduleRows(),
    getUpcomingHostedEvents(now),
    searchParams,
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

  const initialBeginner = params.beginner === '1' || params.fit === 'beginner'
  const initialSolo = params.solo === '1' || params.fit === 'solo'
  const initialFree = params.free === '1' || params.price === 'free'
  const wantsClubsMode =
    params.view === 'clubs' ||
    Boolean(params.region || params.when || initialBeginner || initialSolo || initialFree)

  return (
    <LiveRadarHome
      liveEvents={liveEvents}
      scrubberDays={scrubberDays}
      communities={communities}
      serverNowMs={now.getTime()}
      initialActivityPulse={initialActivityPulse}
      initialMode={wantsClubsMode ? 'clubs' : 'live'}
      initialQuery={params.q ?? ''}
      initialCategory={params.category ?? null}
      initialRegion={params.region ?? null}
      initialWhen={params.when ?? null}
      initialBeginner={initialBeginner}
      initialSolo={initialSolo}
      initialFree={initialFree}
    />
  )
}
