// Pure schedule logic for /this-week. Data lives in the `directory_sessions` table
// (see session-store.ts); src/data/weekly-sessions.seed.json is the initial seed and offline fallback.

import seedSessions from '@/data/weekly-sessions.seed.json'

export type Weekday = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat'
export const WEEKDAYS: Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

/** A LIVE schedule row, shaped like the directory_sessions table. */
export interface ScheduleRow {
  id: string
  communitySlug: string
  kind: 'RECURRING' | 'ONE_OFF' | 'CANCELLATION'
  weekday?: string | null
  eventDate?: string | null
  startTime?: string | null
  endTime?: string | null
  title: string
  place: string
  note?: string | null
  approxTime?: boolean
  pausedUntil?: string | null
  targetId?: string | null
  confirmedAt?: Date | string | null
  hostedEventId?: string | null
  hostedEventSlug?: string | null
  hostedEventPriceCents?: number | null
  sourceUrl?: string | null
  hostName?: string | null
  category?: string | null
}

export interface SessionOccurrence {
  id: string
  slug: string
  kind: 'RECURRING' | 'ONE_OFF'
  date: string // YYYY-MM-DD Singapore
  start: string
  end?: string
  title: string
  place: string
  note?: string
  approxTime?: boolean
  startsAt: Date
  hostedEventId?: string
  hostedEventSlug?: string
  hostedEventPriceCents?: number
  /** One-off events link to their own page (the Meetup, Luma or Telegram post they came from). */
  eventUrl?: string
  hostName?: string
  category?: string
}

export interface SessionDay {
  date: string
  weekday: Weekday
  holiday?: string
  sessions: SessionOccurrence[]
}

interface SeedSession {
  slug: string
  day: string
  start: string
  end?: string
  title: string
  place: string
  note?: string
  approxTime?: boolean
}

export const SEED_CONFIRMED_ON = '2026-12-09'

/** Seed rows, used when the database is unreachable. */
export function seedScheduleRows(): ScheduleRow[] {
  return (seedSessions as SeedSession[]).map((s, i) => ({
    id: `seed-${i}`,
    communitySlug: s.slug,
    kind: 'RECURRING',
    weekday: s.day,
    startTime: s.start,
    endTime: s.end ?? null,
    title: s.title,
    place: s.place,
    note: s.note ?? null,
    approxTime: Boolean(s.approxTime),
    confirmedAt: SEED_CONFIRMED_ON,
  }))
}

// Clubs that run regularly but post the venue/time each week, plus clubs on a break.
export const ROTATING_CLUBS: { slug: string; reason: string }[] = [
  { slug: 'running-department', reason: 'Saturday long runs move around the island; registration on runningdept.com' },
  { slug: 'fast-and-free-running-club', reason: 'Saturday Kaya Run venue is posted on Telegram' },
  { slug: 'easy-pace-run-club', reason: 'Runs every two weeks at a different venue; posted on Instagram' },
  { slug: 'slowflo-run-club', reason: 'Thursday and Sunday runs; times and spot posted on Instagram' },
  { slug: 'offform', reason: 'Sunday morning social runs from a different venue each week' },
  { slug: 'run-jpg', reason: 'Wednesday and Sunday runs from Clarke Quay; check Instagram for times' },
  { slug: 'singapore-frontrunners', reason: 'Saturday run location and time vary; see their weekly schedule' },
  { slug: 'pickleball-players-singapore', reason: 'Dozens of games a week across the island; pick one on Reclub' },
  { slug: 'r-movement', reason: 'Free Sunday walks about once a month; RSVP on Luma' },
  { slug: 'chill-movement', reason: 'Monthly ticketed pop-up events' },
  { slug: 'singapore-sosh-pilates', reason: 'Occasional ticketed events; watch their Luma calendar' },
  { slug: 'social-bellas-pilates', reason: 'Occasional women-only events; watch their Luma calendar' },
  { slug: 'urban-milers', reason: 'On year-end break; Wednesday CBD runs resume in January' },
]

// Singapore public holidays where clubs often cancel or change plans.
export const SG_HOLIDAYS: Record<string, string> = {
  '2026-12-25': 'Christmas Day',
  '2027-01-01': 'New Year’s Day',
  '2027-02-06': 'Chinese New Year',
  '2027-02-07': 'Chinese New Year',
}

const SG_OFFSET_MS = 8 * 60 * 60 * 1000 // Singapore is UTC+8 all year
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function isValidTime(value: unknown): value is string {
  return typeof value === 'string' && TIME_RE.test(value)
}
export function isValidDate(value: unknown): value is string {
  return typeof value === 'string' && DATE_RE.test(value) && !Number.isNaN(Date.parse(value))
}

function sgDateParts(instant: Date) {
  const sg = new Date(instant.getTime() + SG_OFFSET_MS)
  return { y: sg.getUTCFullYear(), m: sg.getUTCMonth(), d: sg.getUTCDate(), wd: sg.getUTCDay() }
}

function isoDate(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10)
}

export function sgToday(now: Date = new Date()): string {
  const t = sgDateParts(now)
  return isoDate(t.y, t.m, t.d)
}

/** Sessions for the next `days` days in Singapore time, skipping ones that started over an hour ago. */
export function getUpcomingSessions(rows: ScheduleRow[], now: Date = new Date(), days = 7): SessionDay[] {
  const today = sgDateParts(now)
  const cancelled = new Set(
    rows.filter((r) => r.kind === 'CANCELLATION' && r.targetId && r.eventDate).map((r) => `${r.targetId}|${r.eventDate}`),
  )
  const result: SessionDay[] = []

  for (let offset = 0; offset < days; offset++) {
    const date = isoDate(today.y, today.m, today.d + offset)
    const weekday = WEEKDAYS[(today.wd + offset) % 7]
    const sessions: SessionOccurrence[] = []

    for (const row of rows) {
      if (!isValidTime(row.startTime)) continue
      if (row.kind === 'RECURRING') {
        if (row.weekday !== weekday) continue
        if (row.pausedUntil && date < row.pausedUntil) continue
        if (cancelled.has(`${row.id}|${date}`)) continue
      } else if (row.kind === 'ONE_OFF') {
        if (row.eventDate !== date) continue
      } else {
        continue
      }
      const [hh, mm] = row.startTime.split(':').map(Number)
      const startsAt = new Date(Date.UTC(today.y, today.m, today.d + offset, hh, mm) - SG_OFFSET_MS)
      if (startsAt.getTime() < now.getTime() - 60 * 60 * 1000) continue
      sessions.push({
        id: row.id,
        slug: row.communitySlug,
        kind: row.kind,
        date,
        start: row.startTime,
        end: isValidTime(row.endTime) ? row.endTime : undefined,
        title: row.title,
        place: row.place,
        note: row.note ?? undefined,
        approxTime: Boolean(row.approxTime),
        startsAt,
        hostedEventId: row.hostedEventId ?? undefined,
        hostedEventSlug: row.hostedEventSlug ?? undefined,
        hostedEventPriceCents:
          typeof row.hostedEventPriceCents === 'number'
            ? row.hostedEventPriceCents
            : undefined,
        eventUrl: row.kind === 'ONE_OFF' && row.sourceUrl ? row.sourceUrl : undefined,
        hostName: row.hostName ?? undefined,
        category: row.category ?? undefined,
      })
    }

    sessions.sort((a, b) => a.start.localeCompare(b.start))
    result.push({ date, weekday, holiday: SG_HOLIDAYS[date], sessions })
  }

  return result
}

/** Oldest confirmation date among LIVE recurring rows (what the page should claim). */
export function oldestConfirmation(rows: ScheduleRow[]): string | null {
  const dates = rows
    .filter((r) => r.kind === 'RECURRING' && r.confirmedAt)
    .map((r) => new Date(r.confirmedAt as string | Date).toISOString().slice(0, 10))
  return dates.length ? dates.sort()[0] : null
}

export function formatSessionTime(start: string, end?: string): string {
  const fmt = (t: string) => {
    const [h, m] = t.split(':').map(Number)
    const suffix = h >= 12 ? 'PM' : 'AM'
    const hour = h % 12 === 0 ? 12 : h % 12
    return m === 0 ? `${hour} ${suffix}` : `${hour}:${String(m).padStart(2, '0')} ${suffix}`
  }
  return end ? `${fmt(start)} – ${fmt(end)}` : fmt(start)
}
