import { prisma } from '@/lib/prisma'
import { getPublishedCommunities } from '@/lib/directory'
import { getLiveScheduleRows } from '@/lib/session-store'
import { getUpcomingSessions } from '@/lib/weekly-sessions'
import {
  buildLiveMapEvents,
  type RawUpcomingHostedEvent,
} from '@/lib/live-map'
import { LiveRadarHome } from '@/components/directory/LiveRadarHome'

export const revalidate = 60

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

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<HomeSearchParams>
}) {
  const now = new Date()
  const [communities, scheduleRows, hostedEvents, params] = await Promise.all([
    getPublishedCommunities(),
    getLiveScheduleRows(),
    getUpcomingHostedEvents(now),
    searchParams,
  ])

  const upcomingDays = getUpcomingSessions(scheduleRows, now, 7)
  const occurrences = upcomingDays.flatMap((day) => day.sessions)
  const liveEvents = buildLiveMapEvents({
    occurrences,
    communities,
    hostedEvents,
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
      communities={communities}
      serverNowMs={now.getTime()}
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
