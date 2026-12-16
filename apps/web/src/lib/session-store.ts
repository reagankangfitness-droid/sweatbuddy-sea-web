import { prisma } from '@/lib/prisma'
import { seedScheduleRows, type ScheduleRow } from '@/lib/weekly-sessions'
import { extractSgDateAndTimes } from '@/lib/hosted-events'

/** LIVE schedule rows from the database; falls back to the seed if the DB is unreachable. */
export async function getLiveScheduleRows(): Promise<ScheduleRow[]> {
  try {
    const rows = await prisma.directorySession.findMany({
      where: { status: 'LIVE' },
      include: {
        hostedEvent: {
          select: {
            id: true,
            slug: true,
            priceCents: true,
            status: true,
            title: true,
            category: true,
            startsAt: true,
            endsAt: true,
            locationName: true,
            host: { select: { name: true, clubName: true } },
          },
        },
      },
      orderBy: [{ communitySlug: 'asc' }, { startTime: 'asc' }],
    })
    if (rows.length === 0) return seedScheduleRows()
    return rows.flatMap((r): ScheduleRow[] => {
      if (r.hostedEvent && r.hostedEvent.status !== 'PUBLISHED') return []
      const activeHosted = r.hostedEvent
      const timing = activeHosted
        ? extractSgDateAndTimes(activeHosted.startsAt, activeHosted.endsAt)
        : null
      return [
        {
          ...r,
          ...(activeHosted && timing
            ? {
                kind: 'ONE_OFF' as const,
                eventDate: timing.date,
                weekday: null,
                startTime: timing.startTime,
                endTime: timing.endTime || null,
                title: activeHosted.title,
                place: activeHosted.locationName,
                hostName: activeHosted.host.clubName || activeHosted.host.name || 'Community Host',
                category: activeHosted.category,
              }
            : { kind: r.kind as ScheduleRow['kind'] }),
          hostedEventId: activeHosted?.id ?? null,
          hostedEventSlug: activeHosted?.slug ?? null,
          hostedEventPriceCents: activeHosted?.priceCents ?? null,
        },
      ]
    })
  } catch (error) {
    console.error('[sessions] Falling back to seed schedule:', error)
    return seedScheduleRows()
  }
}

export const SESSION_KINDS = ['RECURRING', 'ONE_OFF', 'CANCELLATION'] as const
export const WEEKDAY_SLUGS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

function str(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, max) : null
}

export interface SessionInput {
  communitySlug: string
  kind: (typeof SESSION_KINDS)[number]
  weekday: string | null
  eventDate: string | null
  startTime: string | null
  endTime: string | null
  title: string
  place: string
  note: string | null
  approxTime: boolean
  pausedUntil: string | null
  targetId: string | null
  sourceUrl: string | null
  reason: string | null
  hostedEventId: string | null
}

/** Validate a session payload from the admin UI or the agent. Returns an error string or clean data. */
export function parseSessionInput(body: Record<string, unknown>): { error: string } | { data: SessionInput } {
  const kind = SESSION_KINDS.find((k) => k === body.kind) ?? 'RECURRING'
  const communitySlug = str(body.communitySlug, 160)
  if (!communitySlug) return { error: 'communitySlug is required.' }

  const weekday = str(body.weekday, 3)
  const eventDate = str(body.eventDate, 10)
  const startTime = str(body.startTime, 5)
  const endTime = str(body.endTime, 5)
  const pausedUntil = str(body.pausedUntil, 10)
  const timeOk = (t: string | null) => t === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(t)
  const dateOk = (d: string | null) => d === null || (/^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)))

  if (!timeOk(startTime) || !timeOk(endTime)) return { error: 'Times must be HH:MM (24h).' }
  if (!dateOk(eventDate) || !dateOk(pausedUntil)) return { error: 'Dates must be YYYY-MM-DD.' }

  if (kind === 'RECURRING') {
    if (!weekday || !(WEEKDAY_SLUGS as readonly string[]).includes(weekday)) return { error: 'weekday must be sun..sat.' }
    if (!startTime) return { error: 'startTime is required.' }
  }
  if (kind === 'ONE_OFF' && (!eventDate || !startTime)) return { error: 'eventDate and startTime are required.' }
  if (kind === 'CANCELLATION' && (!eventDate || !str(body.targetId, 40))) return { error: 'eventDate and targetId are required.' }

  const title = str(body.title, 200) ?? (kind === 'CANCELLATION' ? 'Cancelled' : null)
  if (!title) return { error: 'title is required.' }

  return {
    data: {
      communitySlug,
      kind,
      weekday: kind === 'RECURRING' ? weekday : null,
      eventDate: kind === 'RECURRING' ? null : eventDate,
      startTime,
      endTime,
      title,
      place: str(body.place, 300) ?? '',
      note: str(body.note, 300),
      approxTime: body.approxTime === true,
      pausedUntil: kind === 'RECURRING' ? pausedUntil : null,
      targetId: str(body.targetId, 40),
      sourceUrl: str(body.sourceUrl, 500),
      reason: str(body.reason, 2000),
      hostedEventId: str(body.hostedEventId, 40),
    },
  }
}
